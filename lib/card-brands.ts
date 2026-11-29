/**
 * Colores de cada tarjeta según su banco o billetera. La app nativa tiene una
 * copia idéntica en mobile/src/lib/card-brands.ts (una prueba lo verifica).
 * Solo colores: no se usan logos ni marcas registradas.
 */
export interface CardColors {
    /** Degradado principal */
    base: string
    deep: string
    /** Onda decorativa de la derecha */
    wave: string
}

function mix(hex: string, target: number, amount: number) {
    const value = parseInt(hex.slice(1), 16)
    const channel = (shift: number) => {
        const c = (value >> shift) & 255
        return Math.round(c + (target - c) * amount)
            .toString(16)
            .padStart(2, "0")
    }
    return `#${channel(16)}${channel(8)}${channel(0)}`
}

/** Degradado y onda salen del mismo color: suaves y sin contrastes que chirríen. */
const tones = (base: string): CardColors => ({ base, deep: mix(base, 0, 0.36), wave: mix(base, 255, 0.16) })

// El azul con naranja es la identidad elegida para Kolqi y BCP: única excepción
const KOLQI: CardColors = { base: "#0032A8", deep: "#001D63", wave: "#FF5000" }

const BRANDS: [RegExp, CardColors][] = [
    [/\byape\b/, tones("#7B2A8C")],
    [/\bplin\b/, tones("#00997A")],
    [/\bbcp\b|credito del peru/, KOLQI],
    [/interbank/, tones("#008A3A")],
    [/\bbbva\b|continental/, tones("#0A5AA8")],
    [/scotia/, tones("#C81B24")],
    [/banbif/, tones("#0068B3")],
    [/pichincha/, tones("#1B3A7A")],
    [/mibanco/, tones("#007A3A")],
    [/falabella|\bcmr\b/, tones("#006B33")],
    [/ripley/, tones("#6A2C91")],
    [/efectivo|\bcash\b/, tones("#0F8264")],
]

/** Colores que el usuario puede elegir a mano; si guardó uno, manda sobre el del banco. */
export const PICKABLE_COLORS = [
    "#00874a", "#0b8f6f", "#0b2a55", "#33415a", "#0a74b8", "#1e50c8", "#6d3ad1",
    "#a3209a", "#d9480f", "#a8680c", "#0f766e", "#c2185b", "#c62828",
]

/** Un color muy claro no deja leer el texto blanco: se oscurece. */
const readable = (hex: string) => {
    const value = parseInt(hex.slice(1), 16)
    const light = (0.299 * ((value >> 16) & 255) + 0.587 * ((value >> 8) & 255) + 0.114 * (value & 255)) / 255
    return light > 0.62 ? mix(hex, 0, 0.38) : hex
}

export function resolveCardColors(account: {
    name?: string | null
    bankName?: string | null
    color?: string | null
}): CardColors {
    const text = `${account.name || ""} ${account.bankName || ""}`
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
    const chosen = account.color?.toLowerCase()
    if (chosen && PICKABLE_COLORS.includes(chosen)) return tones(chosen)
    const brand = BRANDS.find(([pattern]) => pattern.test(text))
    if (brand) return brand[1]
    // Banco no reconocido: el color que eligió el usuario, salvo los que venían por defecto
    const color = account.color?.toLowerCase()
    if (color && /^#[0-9a-f]{6}$/.test(color) && !["#0ea5e9", "#7c3aed", "#5b35d5", "#002a8d", "#0032a8"].includes(color)) {
        return tones(readable(color))
    }
    return KOLQI
}

export interface RingAccount {
    accountType: string
    currencyCode: string
    currentBalance?: unknown
    creditLimit?: unknown
    usedBalance?: unknown
}

/**
 * Anillo de la tarjeta: en crédito, cuánto de la línea está usado; en las demás,
 * qué parte de tu dinero en esa moneda está ahí. Sin datos no se dibuja.
 */
export function cardRing(account: RingAccount, all: RingAccount[]): { percent: number; label: string } | null {
    const clamp = (value: number) => Math.min(100, Math.max(0, Math.round(value)))
    if (account.accountType === "CREDIT_CARD") {
        const limit = Number(account.creditLimit || 0)
        if (limit <= 0) return null
        return { percent: clamp((Math.abs(Number(account.usedBalance || 0)) / limit) * 100), label: "usado" }
    }
    const positive = (a: RingAccount) => Math.max(0, Number(a.currentBalance || 0))
    const total = all
        .filter((a) => a.accountType !== "CREDIT_CARD" && a.currencyCode === account.currencyCode)
        .reduce((sum, a) => sum + positive(a), 0)
    return total > 0 ? { percent: clamp((positive(account) / total) * 100), label: "del total" } : null
}
