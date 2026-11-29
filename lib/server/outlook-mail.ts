import type { ExtractedBankEmailTx } from "@/lib/server/bank-email-parser"
import { parseBankMessage, resolveSenders, senderMatches, stripHtml, type BankMailOptions } from "@/lib/server/bank-mail"

// Outlook, Hotmail y Live: cuentas personales y de trabajo ("common")
const AUTHORITY = "https://login.microsoftonline.com/common/oauth2/v2.0"
const GRAPH = "https://graph.microsoft.com/v1.0"
/** Solo lectura del correo; offline_access permite revisar sin que el usuario abra la app */
export const OUTLOOK_SCOPES = ["offline_access", "User.Read", "Mail.Read"]
/** Los ids de Outlook se marcan para no chocar con los de Gmail en los pendientes */
export const OUTLOOK_ID_PREFIX = "ms:"
const PAGE = 50
const MAX_SCANNED = 300

export function isOutlookConfigured() {
    return Boolean(process.env.MICROSOFT_CLIENT_ID?.trim() && process.env.MICROSOFT_CLIENT_SECRET?.trim())
}

export function resolveOutlookRedirectUri(requestUrl: string): string {
    const configured = process.env.MICROSOFT_REDIRECT_URI?.trim()
    if (configured) return configured
    return `${new URL(requestUrl).origin}/api/auth/microsoft/callback`
}

export function buildOutlookAuthUrl(redirectUri: string, state: string): string {
    const params = new URLSearchParams({
        client_id: process.env.MICROSOFT_CLIENT_ID!.trim(),
        response_type: "code",
        redirect_uri: redirectUri,
        response_mode: "query",
        scope: OUTLOOK_SCOPES.join(" "),
        state,
        prompt: "select_account",
    })
    return `${AUTHORITY}/authorize?${params.toString()}`
}

interface TokenResponse {
    access_token: string
    refresh_token?: string
    expires_in: number
    scope?: string
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
    const res = await fetch(`${AUTHORITY}/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            client_id: process.env.MICROSOFT_CLIENT_ID!.trim(),
            client_secret: process.env.MICROSOFT_CLIENT_SECRET!.trim(),
            scope: OUTLOOK_SCOPES.join(" "),
            ...body,
        }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.access_token) {
        throw new Error(data.error_description || data.error || "Microsoft no entregó el permiso")
    }
    return data as TokenResponse
}

export function exchangeOutlookCode(code: string, redirectUri: string) {
    return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri })
}

/** Correo de la cuenta conectada, para mostrar cuál es */
export async function outlookAccountEmail(accessToken: string): Promise<string | null> {
    const res = await fetch(`${GRAPH}/me?$select=mail,userPrincipalName`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) return null
    const me = await res.json().catch(() => ({}))
    return me.mail || me.userPrincipalName || null
}

/** Permiso vigente del usuario; lo renueva si venció. Null si no conectó o si revocó el acceso. */
export async function getOutlookAccessToken(userId: string, db: any): Promise<string | null> {
    if (!isOutlookConfigured()) return null
    const { data: row } = await db.from("microsoft_tokens").select("*").eq("user_id", userId).maybeSingle()
    if (!row) return null
    if (new Date(row.expiry_date).getTime() - Date.now() > 60_000) return row.access_token
    if (!row.refresh_token) return null
    try {
        const fresh = await tokenRequest({ grant_type: "refresh_token", refresh_token: row.refresh_token })
        // Microsoft entrega un refresh token nuevo en cada renovación: se guarda el último
        await db
            .from("microsoft_tokens")
            .update({
                access_token: fresh.access_token,
                refresh_token: fresh.refresh_token || row.refresh_token,
                expiry_date: new Date(Date.now() + fresh.expires_in * 1000).toISOString(),
                updated_at: new Date().toISOString(),
            })
            .eq("user_id", userId)
        return fresh.access_token
    } catch (error) {
        console.warn("[OUTLOOK_REFRESH_ERROR]", error)
        return null
    }
}

/** Lee y parsea los avisos bancarios de Outlook / Hotmail de los últimos `days` días. */
export async function fetchOutlookBankEmails(
    accessToken: string,
    options: BankMailOptions & { days: number }
): Promise<ExtractedBankEmailTx[]> {
    const senders = resolveSenders(options.selectedBanks, options.customSenders)
    if (senders.length === 0) return []

    const since = new Date(Date.now() - options.days * 86_400_000).toISOString()
    const params = new URLSearchParams({
        $filter: `receivedDateTime ge ${since}`,
        $orderby: "receivedDateTime desc",
        $select: "id,from,subject,body,bodyPreview,receivedDateTime",
        $top: String(PAGE),
    })
    // Todas las carpetas: los avisos a veces caen en "Otros" o en correo no deseado
    let url: string | null = `${GRAPH}/me/messages?${params.toString()}`
    const matched: any[] = []
    let scanned = 0

    while (url && scanned < MAX_SCANNED && matched.length < options.maxResults) {
        const res: Response = await fetch(url, {
            headers: { Authorization: `Bearer ${accessToken}`, Prefer: 'outlook.body-content-type="text"' },
        })
        if (!res.ok) throw new Error(`Outlook respondió ${res.status}`)
        const page = await res.json()
        const messages: any[] = page.value || []
        scanned += messages.length
        for (const m of messages) {
            if (senderMatches(m.from?.emailAddress?.address || "", senders)) matched.push(m)
            if (matched.length >= options.maxResults) break
        }
        url = page["@odata.nextLink"] || null
    }

    const ids = matched.map((m) => `${OUTLOOK_ID_PREFIX}${m.id}`)
    const skipped = options.skip && ids.length ? await options.skip(ids) : new Set<string>()

    const results: ExtractedBankEmailTx[] = []
    for (const m of matched) {
        const id = `${OUTLOOK_ID_PREFIX}${m.id}`
        if (skipped.has(id)) continue
        const raw = String(m.body?.content || "")
        const bodyText = m.body?.contentType === "html" ? stripHtml(raw) : raw
        const name = m.from?.emailAddress?.name || ""
        const address = m.from?.emailAddress?.address || ""
        const parsed = await parseBankMessage({
            messageId: id,
            from: name ? `${name} <${address}>` : address,
            subject: m.subject || "",
            bodyText: bodyText.trim() || m.bodyPreview || "",
            dateIso: new Date(m.receivedDateTime || Date.now()).toISOString(),
        })
        if (parsed) results.push(parsed)
    }
    return results
}
