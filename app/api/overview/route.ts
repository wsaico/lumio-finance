export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { businessIds, parseScope, scopeOfBudget, scopeOfMovement } from "@/lib/finance/scope"
import { createClient } from "@/lib/supabase/server"
import { buildOverview, localDay, type TxRow } from "@/lib/finance/overview"

const PAGE = 1000

export async function GET(request: Request) {
    try {
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

        const { data: profile } = await supabase
            .from("profiles")
            .select("full_name, base_currency, timezone, enabled_currencies")
            .eq("id", user.id)
            .maybeSingle()
        const timeZone = profile?.timezone || "America/Lima"
        const currency = profile?.base_currency || "PEN"
        const today = localDay(new Date(), timeZone)

        const since = new Date()
        since.setMonth(since.getMonth() - 6)

        // Todas las páginas: las cifras nunca salen de una muestra
        const transactions: TxRow[] = []
        for (let from = 0; ; from += PAGE) {
            const { data, error } = await supabase
                .from("transactions")
                .select(
                    "amount, transaction_type, currency_code, transaction_date, expense_category_id, loan_id, savings_goal_id, metadata, account_id, profile_scope, tags"
                )
                .eq("user_id", user.id)
                .gte("transaction_date", since.toISOString())
                .order("transaction_date", { ascending: false })
                .range(from, from + PAGE - 1)
            if (error) throw error
            transactions.push(...(data || []))
            if (!data || data.length < PAGE) break
        }

        const [year, month] = today.split("-").map(Number)
        const [accounts, rules, categories, budgets] = await Promise.all([
            supabase
                .from("accounts")
                .select(
                    "id, name, account_type, currency_code, current_balance, used_balance, credit_limit, last_four_digits, bank_name, color, payment_due_day, closing_day, profile_scope"
                )
                .eq("user_id", user.id)
                .eq("is_active", true)
                .order("sort_order"),
            supabase
                .from("recurring_rules")
                .select("amount, transaction_type, currency_code, next_occurrence, description, rule_name, account_id")
                .eq("user_id", user.id)
                .eq("is_active", true),
            supabase
                .from("expense_categories")
                .select("id, name, color, icon, budget_rule")
                .or(`user_id.is.null,user_id.eq.${user.id}`),
            supabase
                .from("budgets")
                .select("amount, currency_code, include_categories, include_tags, profile_scope")
                .eq("user_id", user.id)
                .eq("is_active", true)
                .eq("budget_month", month)
                .eq("budget_year", year),
        ])
        const failed = accounts.error || rules.error || categories.error || budgets.error
        if (failed) throw failed

        // Personal y empresa nunca se suman juntos
        const scope = parseScope(new URL(request.url).searchParams.get("scope"))
        const business = businessIds(accounts.data || [])
        const inScope = (row: Parameters<typeof scopeOfMovement>[0]) => scopeOfMovement(row, business) === scope

        return NextResponse.json({
            scope,
            firstName: (profile?.full_name || "").split(" ")[0] || null,
            ...buildOverview({
                today,
                timeZone,
                currency,
                transactions: transactions.filter((tx) => inScope(tx as any)),
                accounts: (accounts.data || []).filter((a) => (a.profile_scope || "PERSONAL") === scope),
                rules: (rules.data || []).filter((r) => inScope(r)),
                categories: categories.data || [],
                budgets: (budgets.data || []).filter((b) => scopeOfBudget(b) === scope),
                enabledCurrencies: profile?.enabled_currencies || [],
            }),
        })
    } catch (error: any) {
        if (error?.digest === "DYNAMIC_SERVER_USAGE" || String(error).includes("Dynamic server usage")) {
            throw error
        }
        console.error("[OVERVIEW]", error)
        return NextResponse.json({ error: "No se pudo cargar el resumen" }, { status: 500 })
    }
}
