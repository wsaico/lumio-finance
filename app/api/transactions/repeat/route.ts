export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import * as z from "zod"
import { createClient } from "@/lib/supabase/server"
import { getUserEntitlementsServer } from "@/lib/server/entitlements"
import { TransactionService } from "@/lib/services/transaction-service"
import { computeNextDate, encodeRuleExecution } from "@/app/api/subscriptions/route"

const startSchema = z.object({ id: z.string().uuid(), frequency: z.enum(["WEEKLY", "MONTHLY", "YEARLY"]) })

async function session() {
    const supabase = await createClient()
    const {
        data: { user },
    } = await supabase.auth.getUser()
    return { supabase, user }
}

const fail = (error: unknown) => {
    if ((error as any)?.digest === "DYNAMIC_SERVER_USAGE" || String(error).includes("Dynamic server usage")) throw error
    console.error("[TRANSACTION_REPEAT]", error)
    return NextResponse.json({ error: "No se pudo completar la operación" }, { status: 500 })
}

/** Convierte un movimiento ya registrado en uno que se repite. No cobra nada ahora. */
export async function POST(req: Request) {
    try {
        const { supabase, user } = await session()
        if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
        const parsed = startSchema.safeParse(await req.json().catch(() => null))
        if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 })

        const { entitlements } = await getUserEntitlementsServer(supabase, user)
        if (!entitlements.canCreateRecurring) {
            return NextResponse.json({ error: "Las suscripciones requieren Plan Premium" }, { status: 403 })
        }

        const { data: tx } = await supabase
            .from("transactions")
            .select("*")
            .eq("id", parsed.data.id)
            .eq("user_id", user.id)
            .maybeSingle()
        if (!tx) return NextResponse.json({ error: "No encontré el movimiento" }, { status: 404 })
        if (tx.recurring_rule_id) return NextResponse.json({ error: "Este movimiento ya se repite" }, { status: 409 })
        if (tx.transaction_type !== "EXPENSE" && tx.transaction_type !== "INCOME") {
            return NextResponse.json({ error: "Solo gastos e ingresos pueden repetirse" }, { status: 400 })
        }

        const start = String(tx.transaction_date).slice(0, 10)
        const rule = await TransactionService.createRecurringRule(supabase, {
            userId: user.id,
            accountId: tx.account_id,
            transactionType: tx.transaction_type,
            amount: Number(tx.amount),
            currencyCode: tx.currency_code,
            frequency: parsed.data.frequency,
            interval: 1,
            startDate: start,
            nextOccurrence: computeNextDate(start, parsed.data.frequency, 1),
            description: tx.description,
            expenseCategoryId: tx.expense_category_id,
            incomeCategoryId: tx.income_category_id,
            subcategoryId: tx.subcategory_id,
            executionMethod: encodeRuleExecution({ mode: "SUBSCRIPTION", method: "MANUAL", reminderDays: 3 }),
            metadata: {},
        })
        if (!rule?.id) throw new Error("No se creó la regla")
        const { error } = await supabase
            .from("transactions")
            .update({ recurring_rule_id: rule.id })
            .eq("id", tx.id)
            .eq("user_id", user.id)
        if (error) throw error
        return NextResponse.json({ ruleId: rule.id })
    } catch (error) {
        return fail(error)
    }
}

/** Deja de repetirse; lo ya registrado se conserva. */
export async function DELETE(req: Request) {
    try {
        const { supabase, user } = await session()
        if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
        const id = new URL(req.url).searchParams.get("id")
        if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 })

        const { data: tx } = await supabase
            .from("transactions")
            .select("recurring_rule_id")
            .eq("id", id!)
            .eq("user_id", user.id)
            .maybeSingle()
        if (!tx?.recurring_rule_id) return NextResponse.json({ error: "Este movimiento no se repite" }, { status: 404 })

        const { error } = await supabase
            .from("recurring_rules")
            .update({ is_active: false })
            .eq("id", tx.recurring_rule_id)
            .eq("user_id", user.id)
        if (error) throw error
        await supabase.from("transactions").update({ recurring_rule_id: null }).eq("id", id!).eq("user_id", user.id)
        return NextResponse.json({ ok: true })
    } catch (error) {
        return fail(error)
    }
}
