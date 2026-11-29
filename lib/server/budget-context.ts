import type { SupabaseClient } from '@supabase/supabase-js'
import { buildCategoryIndex, type BudgetTransactionRow } from '@/lib/budgets'
import { getExchangeRatesMap } from '@/lib/currency'
import { businessIds, scopeOfMovement } from '@/lib/finance/scope'

/**
 * Lo necesario para calcular gastos de presupuestos en un rango de fechas, sin
 * una consulta por presupuesto.
 */
export async function loadBudgetContext(supabase: SupabaseClient, userId: string, startIso: string, endIso: string) {
    const own = (table: string) => supabase.from(table).select('id, name, parent_category_id').eq('user_id', userId)
    const system = (table: string) => supabase.from(table).select('id, name, parent_category_id').is('user_id', null)

    const [userExp, sysExp, userInc, sysInc, subcats, rateMap, txResult, accounts] = await Promise.all([
        own('expense_categories'),
        system('expense_categories'),
        own('income_categories'),
        system('income_categories'),
        supabase.from('subcategories').select('id, name, parent_category_id'),
        getExchangeRatesMap(supabase, userId),
        supabase
            .from('transactions')
            .select(
                'amount, currency_code, transaction_type, transaction_date, account_id, expense_category_id, income_category_id, subcategory_id, loan_id, savings_goal_id, tags, metadata, profile_scope'
            )
            .eq('user_id', userId)
            .gte('transaction_date', startIso)
            .lte('transaction_date', endIso),
        supabase.from('accounts').select('id, profile_scope').eq('user_id', userId),
    ])

    const categories = [userExp, sysExp, userInc, sysInc, subcats]
        .flatMap((result) => result.data || [])
        .map((c: any) => ({ id: c.id, name: c.name, parent_id: c.parent_category_id }))
    const transactions: BudgetTransactionRow[] = !txResult.error && txResult.data ? txResult.data : []
    const business = businessIds(accounts.data || [])

    return {
        categoryIndex: buildCategoryIndex(categories),
        rateMap,
        /** Lo personal y lo de la empresa no se mezclan */
        transactionsOf: (scope: string) => transactions.filter((tx) => scopeOfMovement(tx, business) === scope),
    }
}
