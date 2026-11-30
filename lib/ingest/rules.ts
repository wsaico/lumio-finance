/** Reglas puras de ingesta (sin imports, para poder probarlas con `node --test`). */

export interface AccountLike {
    id: string
    name?: string | null
    bank_name?: string | null
    account_type?: string | null
    currency_code?: string | null
    last_four_digits?: string | number | null
}

export interface AccountHint {
    currency: string
    cardLastFour?: string | null
    bankId?: string | null
}

const lower = (v: unknown) => String(v ?? "").toLowerCase()
const isCard = (a: AccountLike) => a.account_type === "CREDIT_CARD"
const sameCurrency = (a: AccountLike, currency: string) =>
    (a.currency_code || "PEN").toUpperCase() === currency.toUpperCase()
const sameCard = (a: AccountLike, lastFour?: string | null) =>
    Boolean(lastFour && a.last_four_digits && String(a.last_four_digits) === String(lastFour))
const sameBank = (a: AccountLike, bankId?: string | null) => {
    const id = lower(bankId)
    if (!id || id === "other") return false
    return lower(a.name).includes(id) || lower(a.bank_name).includes(id)
}

/** Nunca devuelve una cuenta en otra moneda. */
export function pickAccount<T extends AccountLike>(
    accounts: T[],
    hint: AccountHint,
    options: { allowFallback?: boolean } = {}
): T | null {
    const pool = accounts.filter((a) => sameCurrency(a, hint.currency))
    return (
        pool.find((a) => sameCard(a, hint.cardLastFour)) ||
        pool.find((a) => !isCard(a) && sameBank(a, hint.bankId)) ||
        (options.allowFallback ? pool.find((a) => !isCard(a)) : undefined) ||
        null
    )
}

/** Un pago de tarjeta es una transferencia. Solo se resuelve si origen y destino son inequívocos. */
export function pickCardPayment<T extends AccountLike>(
    accounts: T[],
    hint: AccountHint
): { source: T; card: T } | null {
    const pool = accounts.filter((a) => sameCurrency(a, hint.currency))
    const cards = pool.filter(isCard)
    const candidates = hint.cardLastFour
        ? cards.filter((a) => sameCard(a, hint.cardLastFour))
        : cards.filter((a) => sameBank(a, hint.bankId))
    const sources = pool.filter((a) => !isCard(a) && sameBank(a, hint.bankId))
    if (candidates.length !== 1 || sources.length !== 1) return null
    return { source: sources[0], card: candidates[0] }
}

export function findByName<T extends { name?: string | null }>(items: T[], name: string): T | null {
    const target = name.trim().toLowerCase()
    if (!target) return null
    return (
        items.find((i) => lower(i.name).trim() === target) ||
        items.find((i) => lower(i.name).includes(target)) ||
        null
    )
}

const plain = (v: unknown) =>
    lower(v)
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9 ]/g, " ")
        .replace(/\s+/g, " ")
        .trim()

/**
 * La cuenta que el usuario nombró al dictar ("desde Yape", "con mi BCP", "en efectivo").
 * Primero el nombre exacto, luego el que lo contiene, luego el banco. Si hay dudas, null.
 */
export function matchAccountByName<T extends AccountLike>(accounts: T[], said?: string | null): T | null {
    const target = plain(said)
    if (target.length < 2) return null
    const byName = (fn: (name: string) => boolean) => accounts.filter((a) => fn(plain(a.name)))
    const single = (list: T[]) => (list.length === 1 ? list[0] : null)
    const cash = /^(efectivo|cash|billetera)$/.test(target)
    return (
        single(byName((n) => n === target)) ||
        single(byName((n) => n.includes(target) || (n.length >= 3 && target.includes(n)))) ||
        single(accounts.filter((a) => plain(a.bank_name).includes(target))) ||
        (cash ? single(accounts.filter((a) => a.account_type === "CASH")) : null)
    )
}

export function buildSourceKey(source: string, externalId?: string | null): string | null {
    const id = String(externalId ?? "").trim()
    return id ? `${source.toLowerCase()}:${id}` : null
}

/** Acepta "1,500", "1,500.50", "34.5" y "34,50". */
export function parseAmount(raw: string): number | null {
    let s = raw.trim()
    if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) s = s.replace(/,/g, "")
    else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(",", ".")
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
    const n = Number(s)
    return n > 0 ? n : null
}

const AMOUNT = "(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)"
const VERB = "(?:gast[eé]|pagu[eé]|compr[eé]|anota|registra)(?:\\s+un\\s+gasto\\s+de)?"
const SYMBOL = "(s\\/\\.?|us\\$|\\$)?"
const UNIT = "(soles|sol|pen|usd|d[oó]lares|d[oó]lar)"
const TAIL = "\\s+(?:en|de|por|a)\\s+(.{2,40}?)[.!]?$"

const PATTERNS = [
    new RegExp(`^${VERB}\\s+${SYMBOL}\\s*${AMOUNT}\\s*${UNIT}?${TAIL}`, "i"),
    new RegExp(`^${SYMBOL}\\s*${AMOUNT}\\s*${UNIT}${TAIL}`, "i"),
    new RegExp(`^(s\\/\\.?|us\\$|\\$)\\s*${AMOUNT}\\s*${UNIT}?${TAIL}`, "i"),
]

/** "Gasté 34 soles en Starbucks". Devuelve null ante preguntas o frases ambiguas. */
export function parseQuickExpense(
    text: string
): { amount: number; currency: "PEN" | "USD"; vendor: string } | null {
    const clean = text.trim()
    if (/[?¿]/.test(clean) || /^cu[aá]nto/i.test(clean)) return null
    let match: RegExpMatchArray | null = null
    for (const pattern of PATTERNS) {
        match = clean.match(pattern)
        if (match) break
    }
    if (!match) return null
    const [, symbol, rawAmount, unit, vendor] = match
    const amount = parseAmount(rawAmount)
    if (!amount) return null
    const currency = /usd|d[oó]lar|\$/i.test(`${symbol || ""} ${unit || ""}`) ? "USD" : "PEN"
    return { amount, currency, vendor: vendor.trim() }
}
