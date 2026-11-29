/**
 * Avisa cuando una conversión no es de fiar. La app nativa tiene una copia
 * idéntica en mobile/src/lib/rate-status.ts.
 */
export const RATE_MAX_AGE_DAYS = 7

export function rateWarning(input: {
    base: string
    /** Monedas que se están convirtiendo */
    used: string[]
    records: { from_currency: string; to_currency: string; effective_date: string }[]
    now?: Date
}): string | null {
    const { base, records } = input
    const foreign = Array.from(new Set(input.used)).filter((code) => code && code !== base)
    if (foreign.length === 0) return null

    // Las tasas se guardan contra USD o directas entre el par
    const covers = (code: string) =>
        code === "USD" || records.some((r) => r.from_currency === code || r.to_currency === code)
    const missing = [...foreign, base].filter((code) => !covers(code))
    if (missing.length > 0) {
        return `No hay tipo de cambio guardado para ${missing.join(", ")}: las cifras convertidas son solo referenciales. Sincroniza en Divisas.`
    }

    const newest = Math.max(
        ...records
            .filter((r) => [...foreign, base].includes(r.from_currency) || [...foreign, base].includes(r.to_currency))
            .map((r) => Date.parse(r.effective_date)),
        0
    )
    const age = Math.floor(((input.now || new Date()).getTime() - newest) / 86_400_000)
    if (age <= RATE_MAX_AGE_DAYS) return null
    return `El tipo de cambio tiene ${age} días. Actualízalo en Divisas para que las conversiones sean exactas.`
}
