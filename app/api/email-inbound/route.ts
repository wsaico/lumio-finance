export const dynamic = "force-dynamic"

import { timingSafeEqual } from "node:crypto"
import { simpleParser } from "mailparser"
import { NextResponse } from "next/server"
import { getServiceRoleClient } from "@/lib/server/system-settings"
import { aliasFrom, dkimVerified, emailOf, gmailConfirmation } from "@/lib/server/inbound-mail"
import { parseBankMessage, resolveSenders, senderMatches, stripHtml } from "@/lib/server/bank-mail"
import { applyMemoryRulesToExtractedTx } from "@/lib/server/bank-email-parser"
import { loadActiveRules } from "@/lib/server/memory-rules"
import { emailIngestInput, savePending, setPendingStatus } from "@/lib/server/email-pending"
import { ingestTransaction } from "@/lib/services/ingest-service"

const DEFAULT_BANKS = ["bcp", "interbank", "bbva", "scotiabank", "yape", "plin"]

interface InboundPayload {
    to: string
    from: string
    subject?: string
    text?: string
    html?: string
    messageId?: string
    date?: string
    headers?: Array<[string, string]>
}

/**
 * El Worker manda el correo tal cual (message/rfc822) y el destinatario real en x-kolqi-to;
 * también se acepta JSON ya interpretado (pruebas).
 */
async function readMail(req: Request): Promise<InboundPayload | null> {
    const type = req.headers.get("content-type") || ""
    if (type.includes("application/json")) return (await req.json().catch(() => null)) as InboundPayload | null
    const raw = Buffer.from(await req.arrayBuffer())
    if (raw.length === 0 || raw.length > 15 * 1024 * 1024) return null
    const parsed = await simpleParser(raw)
    const headers: Array<[string, string]> = parsed.headerLines.map((h) => {
        const i = h.line.indexOf(":")
        return [h.key, i >= 0 ? h.line.slice(i + 1).trim() : ""]
    })
    return {
        to: req.headers.get("x-kolqi-to") || parsed.to?.toString?.() || "",
        from: parsed.from?.text || "",
        subject: parsed.subject || "",
        text: parsed.text || "",
        html: typeof parsed.html === "string" ? parsed.html : "",
        messageId: parsed.messageId || "",
        date: parsed.date?.toISOString(),
        headers,
    }
}

/** Solo el Worker de Cloudflare conoce la clave compartida */
function authorized(req: Request) {
    const expected = process.env.INBOUND_EMAIL_SECRET?.trim()
    const given = req.headers.get("x-kolqi-inbound-secret")?.trim()
    if (!expected || !given) return false
    const a = Buffer.from(expected)
    const b = Buffer.from(given)
    return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * Recibe cada correo reenviado a <alias>@in.kolqi.app.
 * Responde 200 aunque lo ignore: así nadie puede averiguar qué direcciones existen.
 */
export async function POST(req: Request) {
    if (!authorized(req)) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    const db = getServiceRoleClient()
    if (!db) return NextResponse.json({ error: "Falta SUPABASE_SERVICE_ROLE_KEY" }, { status: 500 })

    const mail = await readMail(req)
    if (!mail?.to || !mail.from) return NextResponse.json({ ok: true, ignored: "incompleto" })

    const alias = aliasFrom(mail.to)
    if (!alias) return NextResponse.json({ ok: true, ignored: "dirección" })
    const { data: row } = await db.from("email_forward_aliases").select("user_id, received_count").eq("alias", alias).maybeSingle()
    if (!row) return NextResponse.json({ ok: true, ignored: "dirección" })
    const userId = row.user_id as string

    const subject = mail.subject || ""
    const text = (mail.text || "").trim() || stripHtml(mail.html || "")
    const now = new Date().toISOString()
    const touch = () =>
        db
            .from("email_forward_aliases")
            .update({ last_received_at: now, received_count: (row.received_count || 0) + 1 })
            .eq("alias", alias)

    // 1) Gmail pide confirmar la dirección: se guarda el código para mostrarlo en la app
    const confirmation = gmailConfirmation(mail.from, subject, text)
    if (confirmation) {
        await db
            .from("email_forward_aliases")
            .update({
                gmail_confirmation_code: confirmation.code,
                gmail_confirmation_url: confirmation.url,
                gmail_confirmation_at: now,
            })
            .eq("alias", alias)
        return NextResponse.json({ ok: true, kind: "gmail-confirmation" })
    }

    // 2) Solo avisos de los bancos que el usuario eligió (o de sus remitentes propios)
    const { data: profile } = await db
        .from("profiles")
        .select("selected_banks, custom_bank_emails, hands_free_mode")
        .eq("id", userId)
        .maybeSingle()
    const senders = resolveSenders(profile?.selected_banks || DEFAULT_BANKS, profile?.custom_bank_emails || [])
    const sender = emailOf(mail.from)
    if (!senderMatches(sender, senders)) {
        await touch()
        return NextResponse.json({ ok: true, ignored: "remitente" })
    }

    const date = new Date(mail.date || now)
    const parsed = await parseBankMessage({
        messageId: `fw:${(mail.messageId || `${sender}-${subject}-${mail.date}`).replace(/[<>\s]/g, "").slice(0, 180)}`,
        from: mail.from,
        subject,
        bodyText: text,
        dateIso: (Number.isNaN(date.getTime()) ? new Date() : date).toISOString(),
    })
    await touch()
    if (!parsed) return NextResponse.json({ ok: true, ignored: "sin movimiento" })

    const rules = await loadActiveRules(db, userId)
    const tx = applyMemoryRulesToExtractedTx(parsed, rules)
    await savePending(db, userId, [tx])

    // 3) Manos libres: se registra solo si la firma del banco es válida y ninguna regla pide revisión
    const verified = dkimVerified(mail.headers || [], mail.from)
    if (profile?.hands_free_mode && verified && !(tx.matchedRuleId && !tx.autoApprovedByRule)) {
        const result = await ingestTransaction(db, { ...emailIngestInput(userId, tx, "EMAIL_FORWARD"), allowAccountFallback: true })
        if (result.status !== "needs_review") await setPendingStatus(db, userId, [tx.externalEmailId], "APPROVED")
        return NextResponse.json({ ok: true, kind: "registered", status: result.status })
    }
    return NextResponse.json({ ok: true, kind: "pending", verified })
}
