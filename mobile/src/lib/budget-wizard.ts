/**
 * Decisiones del asistente de presupuesto, iguales en la web y en la app. La app
 * nativa tiene una copia idéntica en mobile/src/lib/budget-wizard.ts.
 */
export type BudgetTarget = "ALL" | "CATEGORY" | "ACCOUNT"

export const BUDGET_TARGETS: { id: BudgetTarget; title: string; detail: string }[] = [
    { id: "ALL", title: "Todo el mes", detail: "Un límite para todo lo que gastas" },
    { id: "CATEGORY", title: "Una categoría", detail: "Comida, transporte, salidas…" },
    { id: "ACCOUNT", title: "Una cuenta o tarjeta", detail: "Lo que sale por esa cuenta" },
]

export function targetOf(budget: { budgetScope?: string; includeCategories?: string[] }): BudgetTarget {
    if (budget.budgetScope === "ACCOUNT") return "ACCOUNT"
    return budget.includeCategories?.length ? "CATEGORY" : "ALL"
}

/** Nombre propuesto; el usuario puede cambiarlo */
export function suggestedName(target: BudgetTarget, labels: string[], currency: string, business: boolean) {
    const suffix = business ? " (Empresa)" : ""
    if (target === "ALL" || labels.length === 0) return `Gasto del mes en ${currency}${suffix}`
    const extra = labels.length > 1 ? ` y ${labels.length - 1} más` : ""
    return `Tope: ${labels[0]}${extra}${suffix}`
}

export interface MonthSpent {
    year: number
    month: number
    spent: number
}

const round = (value: number) => Math.ceil(value / 10) * 10

/** Montos propuestos a partir de lo que de verdad se gastó en los meses anteriores */
export function amountIdeas(previous: MonthSpent[]) {
    const used = previous.filter((item) => item.spent > 0)
    if (used.length === 0) return []
    const average = used.reduce((sum, item) => sum + item.spent, 0) / used.length
    const ideas = [
        { label: used.length > 1 ? "Tu promedio" : "El mes pasado", amount: round(average) },
        { label: "Ahorrar 10%", amount: round(average * 0.9) },
        { label: "Con holgura", amount: round(average * 1.15) },
    ]
    return ideas.filter((idea, index) => ideas.findIndex((other) => other.amount === idea.amount) === index)
}

/** Cuánto queda por día desde hoy hasta fin de mes */
export function dailyAllowance(amount: number, spent: number, year: number, month: number, now: Date = new Date()) {
    const total = new Date(year, month, 0).getDate()
    const current = now.getFullYear() === year && now.getMonth() + 1 === month
    const days = current ? total - now.getDate() + 1 : total
    return { days, perDay: Math.max(0, Math.round(((amount - spent) / days) * 100) / 100) }
}
