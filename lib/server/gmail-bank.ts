import { google } from "googleapis"
import type { ExtractedBankEmailTx } from "@/lib/server/bank-email-parser"
import { parseBankMessage, resolveSenders, stripHtml, type BankMailOptions } from "@/lib/server/bank-mail"

export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly"

function decodeBase64Url(input: string): string {
    return Buffer.from(input, "base64url").toString("utf-8")
}

function findPart(payload: any, mimeType: string): string {
    if (!payload) return ""
    if (payload.mimeType === mimeType && payload.body?.data) return decodeBase64Url(payload.body.data)
    for (const part of payload.parts || []) {
        const found = findPart(part, mimeType)
        if (found) return found
    }
    return ""
}

function extractBodyText(payload: any): string {
    const plain = findPart(payload, "text/plain")
    if (plain) return plain
    const html = findPart(payload, "text/html")
    if (html) return stripHtml(html)
    return payload?.body?.data ? decodeBase64Url(payload.body.data) : ""
}

/** Lee y parsea los correos bancarios de Gmail. `skip` evita volver a descargar los ya decididos. */
export async function fetchBankEmails(
    auth: any,
    options: BankMailOptions & { newerThan: string }
): Promise<ExtractedBankEmailTx[]> {
    const senders = resolveSenders(options.selectedBanks, options.customSenders)
    if (senders.length === 0) return []

    const gmail = google.gmail({ version: "v1", auth })
    const list = await gmail.users.messages.list({
        userId: "me",
        // Solo direcciones o dominios ya validados: no se pueden inyectar operadores en la búsqueda
        q: `(${senders.map((s) => `from:${s}`).join(" OR ")}) newer_than:${options.newerThan}`,
        maxResults: options.maxResults,
    })
    const ids = (list.data.messages || []).map((m) => m.id).filter(Boolean) as string[]
    const skipped = options.skip && ids.length ? await options.skip(ids) : new Set<string>()

    const results: ExtractedBankEmailTx[] = []
    for (const id of ids) {
        if (skipped.has(id)) continue
        const detail = await gmail.users.messages.get({ userId: "me", id, format: "full" })
        const headers = detail.data.payload?.headers || []
        const header = (name: string) => headers.find((h) => h.name?.toLowerCase() === name)?.value || ""
        const date = new Date(header("date"))
        const parsed = await parseBankMessage({
            messageId: id,
            from: header("from"),
            subject: header("subject"),
            bodyText: extractBodyText(detail.data.payload) || detail.data.snippet || "",
            dateIso: (Number.isNaN(date.getTime()) ? new Date() : date).toISOString(),
        })
        if (parsed) results.push(parsed)
    }
    return results
}
