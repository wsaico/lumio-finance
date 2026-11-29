import type { SupabaseClient } from "@supabase/supabase-js"

/**
 * "Renovar cada mes": la primera vez que se miran los presupuestos de un mes se
 * copian los del mes anterior que tengan renovación activada y falten.
 */
export async function renewBudgets(supabase: SupabaseClient, userId: string, year: number, month: number) {
    const previous = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 }
    const { data, error } = await supabase
        .from("budgets")
        .select("*")
        .eq("user_id", userId)
        .in("budget_year", [year, previous.year])
        .in("budget_month", [month, previous.month])
    if (error || !data) return

    const key = (b: any) => `${b.name}|${b.currency_code}|${b.profile_scope}`
    const current = new Set(data.filter((b) => b.budget_year === year && b.budget_month === month).map(key))
    const copies = data
        .filter(
            (b) =>
                b.budget_year === previous.year &&
                b.budget_month === previous.month &&
                b.is_active !== false &&
                b.auto_renew &&
                !b.is_demo &&
                !current.has(key(b))
        )
        .map(({ id, created_at, updated_at, zbb_allocation_id, ...budget }) => ({
            ...budget,
            budget_year: year,
            budget_month: month,
        }))

    if (copies.length > 0) {
        const { error: insertError } = await supabase.from("budgets").insert(copies)
        if (insertError) console.error("[BUDGET_RENEW]", insertError)
    }
}

/**
 * "Presupuesto dinámico": el total es la suma de los topes por categoría del
 * mismo mes, moneda y ámbito. Sin topes, se queda con el monto escrito.
 */
export function applyDynamicTotals<T extends Record<string, any>>(budgets: T[], scopeOf: (b: T) => string): T[] {
    const isCap = (b: T) => (b.include_categories?.length || 0) > 0 || (b.account_ids?.length || 0) > 0
    return budgets.map((budget) => {
        if (!budget.is_dynamic || isCap(budget)) return budget
        const total = budgets
            .filter(
                (b) =>
                    isCap(b) &&
                    b.budget_year === budget.budget_year &&
                    b.budget_month === budget.budget_month &&
                    b.currency_code === budget.currency_code &&
                    scopeOf(b) === scopeOf(budget)
            )
            .reduce((sum, b) => sum + Number(b.amount || 0), 0)
        return total > 0 ? { ...budget, amount: total } : budget
    })
}
