import * as z from "zod"
import { CURRENCIES } from "@/lib/currencies"

/** Cosas que el chat puede crear, siempre después de que el usuario confirme. */

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const createSchema = z.object({
    kind: z.enum(["budget", "goal", "reminder", "account"]),
    name: z.string().trim().max(80).nullable().catch(null),
    amount: z.coerce.number().positive().max(100_000_000).nullable().catch(null),
    currency: z.string().refine((code) => CURRENCIES.some((c) => c.code === code)).catch("PEN"),
    categoryName: z.string().trim().max(60).nullable().catch(null),
    date: isoDay.nullable().catch(null),
    repeat: z.enum(["NONE", "WEEKLY", "MONTHLY", "YEARLY"]).catch("NONE"),
    accountType: z.enum(["CASH", "BANK", "DIGITAL"]).nullable().catch(null),
})

export type CreateRequest = z.infer<typeof createSchema>
export type CreateKind = CreateRequest["kind"]

/** Lo que el cliente devuelve al confirmar: ya completo, sin huecos. */
export const actionDraftSchema = createSchema.extend({
    name: z.string().trim().min(1).max(80),
    amount: z.coerce.number().min(0).max(100_000_000),
    accountId: z.string().uuid().nullable().catch(null),
})

export type ActionDraft = z.infer<typeof actionDraftSchema>

export interface ActionProposal {
    kind: CreateKind
    draft: ActionDraft
    title: string
    lines: string[]
    button: string
}

const LABELS: Record<CreateKind, { title: string; button: string }> = {
    budget: { title: "Nuevo presupuesto", button: "Crear presupuesto" },
    goal: { title: "Nueva meta de ahorro", button: "Crear meta" },
    reminder: { title: "Nuevo recordatorio de pago", button: "Crear recordatorio" },
    account: { title: "Nueva cuenta", button: "Crear cuenta" },
}

const REPEAT_LABEL = { NONE: "Una sola vez", WEEKLY: "Cada semana", MONTHLY: "Cada mes", YEARLY: "Cada año" }
const ACCOUNT_LABEL = { CASH: "Efectivo", BANK: "Cuenta de banco", DIGITAL: "Billetera digital" }

export const money = (currency: string, amount: number) =>
    `${currency === "PEN" ? "S/" : currency === "USD" ? "US$" : "€"} ${amount.toFixed(2)}`

function addMonths(day: string, months: number) {
    const [y, m, d] = day.split("-").map(Number)
    const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate()
    return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10)
}

/** Pregunta lo que falta; si no falta nada, arma la propuesta. */
export function buildProposal(
    request: CreateRequest,
    context: { today: string; accountId?: string | null; accountName?: string | null }
): { ask: string } | { proposal: ActionProposal } {
    const { kind, currency } = request
    let { name, amount, date } = request

    if (kind === "budget") {
        if (!amount) return { ask: "¿De cuánto es el presupuesto y para qué? Ejemplo: **500 soles para Comida**." }
        name = request.categoryName ? `Presupuesto ${request.categoryName}` : name || "Presupuesto del mes"
    } else if (kind === "goal") {
        if (!name || !amount) return { ask: "¿Para qué es la meta y cuánto quieres juntar? Ejemplo: **Viaje a Cusco, 1500 soles**." }
        // Sin fecha, o con una que ya pasó, se propone un año y se dice en la tarjeta
        if (!date || date <= context.today) date = addMonths(context.today, 12)
    } else if (kind === "reminder") {
        if (!name || !amount || !date) {
            return { ask: "Dime qué pago es, el monto y cuándo vence. Ejemplo: **Internet 89 soles el 15, cada mes**." }
        }
        if (!context.accountId) {
            return { ask: `Primero necesitas una cuenta en ${currency} desde la que pagar. Puedes decirme: **crea una cuenta de banco BCP**.` }
        }
    } else {
        if (!name) return { ask: "¿Cómo se llama la cuenta? Ejemplo: **cuenta de banco BCP con 800 soles**." }
        amount = amount || 0
    }

    const draft: ActionDraft = {
        ...request,
        name: name!,
        amount: amount!,
        date,
        accountType: request.accountType || (kind === "account" ? "BANK" : null),
        accountId: kind === "reminder" ? context.accountId! : null,
    }

    const lines =
        kind === "budget"
            ? [`${money(currency, draft.amount)} este mes`, `Categoría: ${draft.categoryName || "todos tus gastos"}`]
            : kind === "goal"
              ? [draft.name, `Juntar ${money(currency, draft.amount)}`, `Hasta el ${draft.date}`]
              : kind === "reminder"
                ? [
                      `${draft.name} · ${money(currency, draft.amount)}`,
                      `Vence el ${draft.date} · ${REPEAT_LABEL[draft.repeat]}`,
                      `Se pagará desde ${context.accountName}`,
                  ]
                : [draft.name, ACCOUNT_LABEL[draft.accountType!], `Saldo inicial ${money(currency, draft.amount)}`]

    return { proposal: { kind, draft, ...LABELS[kind], lines } }
}

const KIND_WORDS: [CreateKind, RegExp][] = [
    ["reminder", /recordatorio|recu[eé]rdame/i],
    ["budget", /presupuesto/i],
    ["goal", /\bmeta\b/i],
    ["account", /(crea|crear|agrega|agregar|a[ñn]ade|nueva)\s+(una\s+)?(nueva\s+)?cuenta/i],
]
const CREATE_VERB = /\b(crea|crear|cr[eé]ame|agrega|agregar|a[ñn]ade|nuevo|nueva|pon|ponme|quiero|recu[eé]rdame)\b/i

/** Reconoce el pedido sin modelo. Debe revisarse antes que "gasté X en Y". */
export function parseCreateWithoutModel(text: string): CreateRequest | null {
    if (!CREATE_VERB.test(text)) return null
    const kind = KIND_WORDS.find(([, words]) => words.test(text))?.[0]
    if (!kind) return null
    const amount = text.match(/(\d+(?:[.,]\d{1,2})?)/)?.[1]
    const target = text.match(/\b(?:para|de comida|llamad[ao]|en)\s+([a-záéíóúñ][\wáéíóúñ ]{1,40})$/i)?.[1]?.trim()
    return createSchema.parse({
        kind,
        name: kind === "budget" ? null : target || null,
        amount: amount ? Number(amount.replace(",", ".")) : null,
        currency: /d[oó]lar|usd|\$/i.test(text) ? "USD" : "PEN",
        categoryName: kind === "budget" ? target || null : null,
        date: null,
        repeat: /cada mes|mensual/i.test(text) ? "MONTHLY" : "NONE",
        accountType: null,
    })
}
