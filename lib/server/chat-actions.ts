import type { SupabaseClient } from "@supabase/supabase-js"
import { POST as postAccount } from "@/app/api/accounts/route"
import { POST as postBudget } from "@/app/api/budgets/route"
import { POST as postGoal } from "@/app/api/savings-goals/route"
import { POST as postTransaction } from "@/app/api/transactions/route"
import type { ActionDraft } from "@/lib/ai/actions"
import { resolveCategory, getCategoryDefaults } from "@/lib/category-utils"

/**
 * Crea lo confirmado en el chat llamando a las mismas rutas que usan los
 * formularios: así valen las mismas validaciones y límites de plan.
 */

const fold = (value: string) =>
    value.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase()

export async function findExpenseCategory(supabase: SupabaseClient, userId: string, name: string) {
    const { data } = await supabase
        .from("expense_categories")
        .select("id, name, user_id")
        .or(`user_id.is.null,user_id.eq.${userId}`)
    const wanted = fold(name)
    // La categoría propia gana a la del sistema con el mismo nombre
    const rows = [...(data || [])].sort((a, b) => Number(Boolean(b.user_id)) - Number(Boolean(a.user_id)))
    return (
        rows.find((c) => fold(c.name) === wanted) ||
        rows.find((c) => fold(c.name).includes(wanted) || wanted.includes(fold(c.name))) ||
        null
    )
}

/** Cuenta desde la que se pagaría un recordatorio: misma moneda y, mejor, no de crédito. */
export async function findPaymentAccount(supabase: SupabaseClient, userId: string, currency: string) {
    const { data } = await supabase
        .from("accounts")
        .select("id, name, account_type")
        .eq("user_id", userId)
        .eq("currency_code", currency)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
    return data?.find((a) => a.account_type !== "CREDIT_CARD") || data?.[0] || null
}

async function call(handler: (req: any) => Promise<Response>, body: unknown) {
    const res = await handler(
        new Request("http://internal/chat-action", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        })
    )
    if (res.ok) return null
    const text = await res.text()
    try {
        return String(JSON.parse(text).error || "No se pudo guardar")
    } catch {
        return "No se pudo guardar"
    }
}

const failed = (reason: string) => ({ actionType: "ACTION_FAILED", reply: `No lo creé: ${reason}` })
const created = (reply: string) => ({ actionType: "ACTION_CREATED", reply })

export async function executeAction(
    supabase: SupabaseClient,
    userId: string,
    draft: ActionDraft,
    today: string
) {
    const { kind, name, amount, currency } = draft

    if (kind === "budget") {
        const [year, month] = today.split("-").map(Number)
        const { data: existing } = await supabase
            .from("budgets")
            .select("id")
            .eq("user_id", userId)
            .eq("name", name)
            .eq("budget_year", year)
            .eq("budget_month", month)
            .eq("currency_code", currency)
            .limit(1)
        if (existing?.length) return failed(`ya tienes **${name}** este mes. Edítalo en Presupuestos.`)

        let categoryId: string | null = null
        if (draft.categoryName) {
            const category = await findExpenseCategory(supabase, userId, draft.categoryName)
            // Sin la categoría, el presupuesto contaría todos los gastos: mejor avisar
            if (!category) return failed(`no encontré la categoría **${draft.categoryName}**.`)
            categoryId = await resolveCategory(
                supabase,
                "expense_categories",
                category.id,
                userId,
                getCategoryDefaults("EXPENSE")
            )
        }
        const error = await call(postBudget, {
            name,
            amount,
            currencyCode: currency,
            budgetMonth: month,
            budgetYear: year,
            includeCategories: categoryId ? [categoryId] : [],
        })
        return error ? failed(error) : created(`Listo ✅ **${name}** quedó creado en **Presupuestos**.`)
    }

    if (kind === "goal") {
        const { data: existing } = await supabase
            .from("savings_goals")
            .select("id")
            .eq("user_id", userId)
            .eq("name", name)
            .eq("status", "ACTIVE")
            .limit(1)
        if (existing?.length) return failed(`ya tienes una meta activa llamada **${name}**.`)
        const folded = fold(name)
        const error = await call(postGoal, {
            name,
            goalType: folded.includes("emergencia") ? "EMERGENCY" : folded.includes("viaje") ? "TRAVEL" : "OTHER",
            targetAmount: amount,
            currency,
            targetDate: draft.date,
        })
        return error ? failed(error) : created(`Listo ✅ La meta **${name}** ya está en **Metas**.`)
    }

    if (kind === "account") {
        const { data: existing } = await supabase
            .from("accounts")
            .select("id")
            .eq("user_id", userId)
            .eq("name", name)
            .eq("currency_code", currency)
            .limit(1)
        if (existing?.length) return failed(`ya tienes una cuenta llamada **${name}**.`)
        const error = await call(postAccount, { name, type: draft.accountType || "BANK", currency, balance: amount })
        return error ? failed(error) : created(`Listo ✅ La cuenta **${name}** ya está en **Cuentas**.`)
    }

    const { data: existing } = await supabase
        .from("recurring_rules")
        .select("id")
        .eq("user_id", userId)
        .eq("description", name)
        .eq("next_occurrence", draft.date)
        .eq("is_active", true)
        .limit(1)
    if (existing?.length) return failed(`ya existe el recordatorio **${name}** para ese día.`)

    const category =
        (draft.categoryName && (await findExpenseCategory(supabase, userId, draft.categoryName))) ||
        (await findExpenseCategory(supabase, userId, "Servicios")) ||
        (await findExpenseCategory(supabase, userId, "Otros"))
    if (!category) return failed("no encontré una categoría de gasto para guardarlo.")

    const repeats = draft.repeat !== "NONE"
    const error = await call(postTransaction, {
        type: "EXPENSE",
        accountId: draft.accountId,
        amount,
        currency,
        categoryId: category.id,
        date: `${draft.date}T17:00:00.000Z`,
        description: name,
        recurrence: repeats ? draft.repeat : undefined,
        metadata: {
            mode: repeats ? "RECURRING" : "UPCOMING",
            initialPaymentState: "PENDING",
            dueDate: draft.date,
            reminderDays: 3,
            source: "CHAT",
        },
    })
    return error ? failed(error) : created(`Listo ✅ Te recordaré **${name}** el ${draft.date}. Está en **Suscripciones y programados**.`)
}
