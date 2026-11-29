export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { calculateBudgetSpent, getMonthDateRangeUTC } from '@/lib/budgets'
import { DEFAULT_CURRENCY } from '@/lib/currencies'
import { loadBudgetContext } from '@/lib/server/budget-context'
import { getUserEntitlementsServer } from '@/lib/server/entitlements'

/**
 * Cuánto se gastó este mes y los tres anteriores en lo que se quiere limitar,
 * con el mismo cálculo que usan los presupuestos.
 */
export async function GET(request: NextRequest) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const params = request.nextUrl.searchParams
    const list = (name: string) => (params.get(name) || '').split(',').filter(Boolean)
    const year = Number(params.get('year')) || new Date().getFullYear()
    const month = Number(params.get('month')) || new Date().getMonth() + 1
    const months = [0, 1, 2, 3].map((back) => {
        const date = new Date(year, month - 1 - back, 1)
        return { year: date.getFullYear(), month: date.getMonth() + 1 }
    })

    const { timezone } = await getUserEntitlementsServer(supabase, user)
    const oldest = months[months.length - 1]
    const context = await loadBudgetContext(
        supabase,
        user.id,
        getMonthDateRangeUTC(oldest.year, oldest.month, timezone).startIso,
        getMonthDateRangeUTC(year, month, timezone).endIso
    )
    const transactions = context.transactionsOf(params.get('profileScope') === 'BUSINESS' ? 'BUSINESS' : 'PERSONAL')
    const accounts = list('accounts')

    const [current, ...previous] = months.map((period) => ({
        ...period,
        spent: calculateBudgetSpent(
            {
                budget_year: period.year,
                budget_month: period.month,
                currency_code: params.get('currency') || DEFAULT_CURRENCY,
                budget_scope: accounts.length ? 'ACCOUNT' : 'GLOBAL',
                account_ids: accounts,
                include_categories: list('categories'),
            },
            transactions,
            context.categoryIndex,
            context.rateMap,
            timezone
        ),
    }))

    return NextResponse.json({ current, previous })
}
