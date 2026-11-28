import { google } from "googleapis"
import {
    PERU_BANK_EMAIL_CATALOG,
    parseBankEmailDeterministic,
    parseBankEmailWithGemini,
    type ExtractedBankEmailTx,
} from "@/lib/server/bank-email-parser"

export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly"

function decodeBase64Url(input: string): string {
    return Buffer.from(input, "base64url").toString("utf-8")
}

function stripHtml(html: string) {
    return html
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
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

/** Lee y parsea los correos bancarios. `skip` evita volver a descargar los ya decididos. */
export async function fetchBankEmails(
    auth: any,
    options: {
        selectedBanks: string[]
        customSenders: string[]
        newerThan: string
        maxResults: number
        skip?: (messageIds: string[]) => Promise<Set<string>>
    }
): Promise<ExtractedBankEmailTx[]> {
    const catalogSenders = PERU_BANK_EMAIL_CATALOG.filter(
        (b) => options.selectedBanks.length === 0 || options.selectedBanks.includes(b.id)
    ).flatMap((b) => b.senders)
    // Solo direcciones o dominios: evita inyectar operadores en la búsqueda de Gmail
    const customSenders = options.customSenders.filter((s) => /^[\w.+-]*@?[\w-]+(\.[\w-]+)+$/.test(s))
    const senders = Array.from(new Set([...catalogSenders, ...customSenders]))
    if (senders.length === 0) return []

    const gmail = google.gmail({ version: "v1", auth })
    const list = await gmail.users.messages.list({
        userId: "me",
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
        const params = {
            messageId: id,
            from: header("from"),
            subject: header("subject"),
            bodyText: extractBodyText(detail.data.payload) || detail.data.snippet || "",
            dateIso: (Number.isNaN(date.getTime()) ? new Date() : date).toISOString(),
        }
        const parsed =
            parseBankEmailDeterministic(params) ||
            (params.bodyText.length > 20 ? await parseBankEmailWithGemini(params) : null)
        if (parsed) results.push(parsed)
    }
    return results
}
