import {
    PERU_BANK_EMAIL_CATALOG,
    parseBankEmailDeterministic,
    parseBankEmailWithGemini,
    type ExtractedBankEmailTx,
} from "@/lib/server/bank-email-parser"

/** Lo que comparten Gmail y Outlook: a quién buscar y cómo leer cada aviso del banco. */
export interface BankMailOptions {
    selectedBanks: string[]
    customSenders: string[]
    maxResults: number
    /** Ids ya aprobados o descartados: no se vuelven a descargar */
    skip?: (messageIds: string[]) => Promise<Set<string>>
}

/** Remitentes del catálogo elegidos más los propios (solo direcciones o dominios válidos). */
export function resolveSenders(selectedBanks: string[], customSenders: string[]): string[] {
    const catalog = PERU_BANK_EMAIL_CATALOG.filter(
        (b) => selectedBanks.length === 0 || selectedBanks.includes(b.id)
    ).flatMap((b) => b.senders)
    const custom = customSenders.filter((s) => /^[\w.+-]*@?[\w-]+(\.[\w-]+)+$/.test(s))
    return Array.from(new Set([...catalog, ...custom].map((s) => s.toLowerCase())))
}

/** ¿El remitente es uno de los buscados? Una dirección exacta o cualquier correo de ese dominio. */
export function senderMatches(address: string, senders: string[]): boolean {
    const from = address.trim().toLowerCase()
    if (!from) return false
    const domain = from.split("@")[1] || ""
    return senders.some((s) => {
        if (s.includes("@") && !s.startsWith("@")) return from === s
        const d = s.replace(/^@/, "")
        return domain === d || domain.endsWith(`.${d}`)
    })
}

/** Primero las reglas propias de cada banco; si no reconoce el formato, la IA. */
export async function parseBankMessage(params: {
    messageId: string
    from: string
    subject: string
    bodyText: string
    dateIso: string
}): Promise<ExtractedBankEmailTx | null> {
    return (
        parseBankEmailDeterministic(params) ||
        (params.bodyText.length > 20 ? await parseBankEmailWithGemini(params) : null)
    )
}

export function stripHtml(html: string) {
    return html
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/\s+/g, " ")
}
