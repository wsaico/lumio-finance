export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import {
    applyMemoryRulesToExtractedTx,
    inferCategoryFromText,
    parseNaturalRuleToStructure,
} from "@/lib/server/bank-email-parser"
import { loadActiveRules } from "@/lib/server/memory-rules"
import { ingestTransaction } from "@/lib/services/ingest-service"
import { parseQuickExpense } from "@/lib/ingest/rules"
import { getMonthDateRangeInTimezone } from "@/lib/timezone"

export async function POST(req: Request) {
    try {
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: "No autorizado" }, { status: 401 })
        }

        const { message } = await req.json()
        const text = String(message || "").trim()
        const lower = text.toLowerCase()
        const firstName =
            (user.user_metadata?.full_name || "amigo").split(" ")[0] || "amigo"

        // 1. Explain Memory ("Explícame cómo funciona la memoria")
        if (
            lower.includes("cómo funciona la memoria") ||
            lower.includes("como funciona la memoria") ||
            lower === "memoria"
        ) {
            return NextResponse.json({
                reply: `¡Claro, ${firstName}! 💜 Te cuento cómo funciona la memoria de Lumio.\n\nLa memoria son las **reglas** que voy aprendiendo sobre cómo clasificar tus gastos. Por ejemplo, si me dices **"siempre que gaste en Starbucks, ponlo en Comida y bebidas"**, creo una regla y de ahí en adelante clasifico esos gastos solito, sin que me lo repitas.\n\n**Cómo funciona:**\n• Cada regla puede clasificar por **comercio, tarjeta o monto**.\n• Por defecto aplica a **todos tus gastos** (o solo a tu perfil Personal o Empresa).\n• Las puedes **crear, ver, editar y eliminar** cuando quieras.\n\nSi quieres crear alguna regla ahora mismo, dime algo como **"siempre que gaste en Uber, ponlo en Auto y movilidad"** o adminístralas en **Memoria / Reglas** (/dashboard/memory).\n\n¿Quieres crear alguna regla o tienes alguna duda puntual? 🙌`,
                actionType: "INFO_MEMORY",
            })
        }

        // 2. Create a Memory Rule directly from chat ("siempre que gaste en X, ponlo en Y")
        if (
            lower.includes("siempre que gaste") ||
            lower.includes("cuando pague") ||
            lower.includes("ponlo en") ||
            lower.includes("categorízalo como") ||
            lower.includes("categorizalo como")
        ) {
            const parsed = parseNaturalRuleToStructure(text)
            if (!parsed) {
                return NextResponse.json({
                    reply: `No entendí bien la regla, ${firstName}. Dímela así: **"siempre que gaste en Uber, ponlo en Auto y movilidad"**.`,
                    actionType: "RULE_NOT_UNDERSTOOD",
                })
            }

            const { error: ruleError } = await supabase.from("memory_rules").insert({
                user_id: user.id,
                natural_phrase: parsed.naturalPhrase,
                condition_field: parsed.conditionField,
                condition_operator: parsed.conditionOperator,
                condition_value: parsed.conditionValue,
                target_category_name: parsed.targetCategoryName,
                target_profile: parsed.targetProfile,
                auto_apply: parsed.autoApply,
                is_active: true,
            })
            if (ruleError) throw ruleError

            return NextResponse.json({
                reply: `¡Listo, ${firstName}! ✨ Guardé esta regla en tu **Memoria**:\n\n• **Cuando:** ${parsed.conditionField === "VENDOR" ? "el comercio contiene" : "se cumple"} **"${parsed.conditionValue}"**\n• **Entonces:** categorizar en **${parsed.targetCategoryName}**\n\nLa aplicaré a los gastos que detecte en tu correo o registres por chat.`,
                actionType: "RULE_CREATED",
            })
        }

        // 3. Conversational Expense Prompt ("Quiero registrar un gasto")
        if (
            lower === "quiero registrar un gasto" ||
            lower === "registrar un gasto" ||
            lower === "anotar un gasto"
        ) {
            return NextResponse.json({
                reply: `¡Perfecto, ${firstName}! 💜 Cuéntame: ¿cuánto fue, en qué comercio y de qué fue? (Por ejemplo: *"Gasté 34 soles en Starbucks"*). Así lo registro al toque.`,
                actionType: "PROMPT_EXPENSE",
            })
        }

        // 4. Registro rápido ("Gasté 45 soles en Uber")
        const quick = parseQuickExpense(text)
        if (quick) {
            const { amount, currency, vendor } = quick
            const preset = inferCategoryFromText(vendor, text)
            const now = new Date().toISOString()
            const tx = applyMemoryRulesToExtractedTx(
                {
                    id: "chat",
                    externalEmailId: "",
                    bankId: "",
                    bankName: "",
                    vendor,
                    description: text,
                    amount,
                    currencyCode: currency,
                    transactionType: "EXPENSE",
                    cardLastFour: null,
                    sourceLabel: "Lumio AI",
                    suggestedCategoryName: preset.name,
                    suggestedCategoryColor: preset.color,
                    suggestedCategoryIcon: preset.icon,
                    profileScope: "PERSONAL",
                    transactionDate: now,
                },
                await loadActiveRules(supabase, user.id)
            )

            const { count } = await supabase
                .from("accounts")
                .select("id", { count: "exact", head: true })
                .eq("user_id", user.id)

            const result = await ingestTransaction(supabase, {
                userId: user.id,
                source: "CHAT",
                type: "EXPENSE",
                amount,
                currency,
                date: now,
                description: vendor.toUpperCase(),
                notes: `Registrado con Lumio AI: "${text}"`,
                category: {
                    name: tx.suggestedCategoryName,
                    icon: tx.suggestedCategoryIcon,
                    color: tx.suggestedCategoryColor,
                },
                tags: [tx.profileScope === "BUSINESS" ? "Empresa" : "Personal", "Lumio AI"],
                profileScope: tx.profileScope,
                metadata: { mode: "AI_CHAT" },
                allowAccountFallback: true,
                // Solo se crea una cuenta si el usuario aún no tiene ninguna
                createAccount: count
                    ? undefined
                    : {
                          name: "Efectivo / Principal",
                          account_type: "CASH",
                          initial_balance: 0,
                          current_balance: 0,
                          icon: "wallet",
                          color: "#7C3AED",
                          is_active: true,
                      },
            })

            if (result.status !== "created") {
                return NextResponse.json({
                    reply: result.status === "needs_review"
                        ? `No lo registré, ${firstName}: ${result.reason.toLowerCase()}. Crea la cuenta en **Dinero** y vuelve a intentarlo.`
                        : "Ese movimiento ya estaba registrado.",
                    actionType: "TX_NOT_CREATED",
                })
            }

            return NextResponse.json({
                reply: `¡Anotado al toque, ${firstName}! ✅\n\n• **Comercio:** ${vendor.toUpperCase()}\n• **Monto:** ${currency === "USD" ? "USD " : "S/ "}${amount.toFixed(2)}\n• **Categoría:** ${tx.suggestedCategoryName}\n• **Cuenta:** ${result.accountName}\n\nYa puedes verlo en tu inicio y en **Movimientos**.`,
                actionType: "TX_CREATED",
            })
        }

        // 5. Analyze real spending from database
        // Mes en la zona horaria del usuario
        const { data: profile } = await supabase
            .from("profiles")
            .select("timezone")
            .eq("id", user.id)
            .maybeSingle()
        const timezone = profile?.timezone || "America/Lima"
        const [year, month] = new Intl.DateTimeFormat("en-CA", { timeZone: timezone })
            .format(new Date())
            .split("-")
            .map(Number)
        const { startIso: monthStart } = getMonthDateRangeInTimezone(year, month, timezone)
        const { data: monthTxs } = await supabase
            .from("transactions")
            .select("amount, currency_code, transaction_type, description, transaction_date")
            .eq("user_id", user.id)
            .gte("transaction_date", monthStart)
            .order("transaction_date", { ascending: false })
            .limit(100)

        const expenses = ((monthTxs || []) as any[]).filter((t) => t.transaction_type === "EXPENSE")
        const totalPen = expenses
            .filter((t) => (t.currency_code || "PEN") === "PEN")
            .reduce((s, t) => s + Number(t.amount || 0), 0)

        const byVendor = new Map<string, number>()
        // Solo soles: no se suman monedas distintas
        for (const t of expenses.filter((e) => (e.currency_code || "PEN") === "PEN")) {
            const v = (t.description || "Otros").trim()
            byVendor.set(v, (byVendor.get(v) || 0) + Number(t.amount || 0))
        }
        const topVendors = Array.from(byVendor.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)

        const topSummary =
            topVendors.length > 0
                ? topVendors.map(([v, amt], i) => `${i + 1}. **${v}** (S/ ${amt.toFixed(2)})`).join("\n")
                : "Aún no tienes comercios registrados este mes."

        return NextResponse.json({
            reply: `¡Hola, ${firstName}! 💜 Revisé tus movimientos de este mes:\n\n• **Gastos acumulados:** S/ ${totalPen.toFixed(2)} (${expenses.length} movimientos)\n\n**Tus principales comercios:**\n${topSummary}\n\nPuedes decirme:\n• *"Gasté 25 soles en Starbucks"* para anotarlo al instante.\n• *"Siempre que gaste en Uber, ponlo en Auto y movilidad"* para crear una regla en tu Memoria.`,
            actionType: "ANALYSIS",
        })
    } catch (error: any) {
        if (
            error &&
            (error.digest === "DYNAMIC_SERVER_USAGE" ||
                String(error).includes("Dynamic server usage"))
        ) {
            throw error
        }
        console.error("[LUMIO_AI_CHAT_ERROR]", error)
        return NextResponse.json(
            { error: "No se pudo procesar tu mensaje en Lumio AI" },
            { status: 500 }
        )
    }
}
