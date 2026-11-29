import { randomBytes } from "node:crypto"

/** Dominio que recibe los reenvíos (Cloudflare Email Routing → Worker → /api/email-inbound) */
export const INBOUND_DOMAIN = (process.env.INBOUND_EMAIL_DOMAIN || "in.kolqi.app").trim().toLowerCase()

/** Dirección secreta nueva: 12 letras y números, difícil de adivinar */
export function newAlias(): string {
    const chars = "abcdefghijkmnpqrstuvwxyz23456789"
    const bytes = randomBytes(12)
    return Array.from(bytes, (b) => chars[b % chars.length]).join("")
}

export const aliasAddress = (alias: string) => `${alias}@${INBOUND_DOMAIN}`

/** "Nombre <correo@x.com>" → "correo@x.com" */
export function emailOf(value: string): string {
    const match = value.match(/<([^>]+)>/)
    return (match ? match[1] : value).trim().toLowerCase()
}

/** El alias si la dirección es de nuestro dominio de reenvío; si no, null */
export function aliasFrom(to: string, domain = INBOUND_DOMAIN): string | null {
    const address = emailOf(to)
    const [local, host] = address.split("@")
    if (!local || host !== domain) return null
    // Gmail puede agregar "+etiqueta"; se ignora
    const alias = local.split("+")[0]
    return /^[a-z0-9]{10,32}$/.test(alias) ? alias : null
}

/** Gmail manda un código para confirmar la dirección de reenvío. Lo guardamos para mostrarlo. */
export function gmailConfirmation(from: string, subject: string, text: string): { code: string | null; url: string | null } | null {
    const sender = emailOf(from)
    if (sender !== "forwarding-noreply@google.com") return null
    const code = (subject.match(/#(\d{6,12})/) || text.match(/\b(\d{9})\b/))?.[1] || null
    const url = text.match(/https:\/\/mail(?:-settings)?\.google\.com\/mail\/[^\s"'<>)]+/)?.[0] || null
    return { code, url }
}

/**
 * ¿El aviso lleva la firma digital (DKIM) válida del dominio del banco?
 * Gmail la conserva al reenviar y deja el resultado en Authentication-Results o ARC-Authentication-Results.
 */
export function dkimVerified(headers: Array<[string, string]>, fromAddress: string): boolean {
    const senderDomain = emailOf(fromAddress).split("@")[1]
    if (!senderDomain) return false
    const results = headers
        .filter(([k]) => /^(arc-)?authentication-results$/i.test(k))
        .map(([, v]) => v.toLowerCase())
    return results.some((value) =>
        value.split(";").some((part) => {
            if (!/\bdkim=pass\b/.test(part)) return false
            const d = part.match(/header\.(?:d|i)=@?([a-z0-9.-]+)/)?.[1]
            return Boolean(d && (senderDomain === d || senderDomain.endsWith(`.${d}`) || d.endsWith(`.${senderDomain}`)))
        })
    )
}
