export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import {
    parseNaturalRuleToStructure,
    inferCategoryFromText,
    type MemoryRuleRecord,
} from "@/lib/server/bank-email-parser"
import { TransactionService } from "@/lib/services/transaction-service"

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
            const currentRules: MemoryRuleRecord[] = Array.isArray(
                user.user_metadata?.memory_rules
            )
                ? user.user_metadata.memory_rules
                : []

            const newRule: MemoryRuleRecord = {
                id: `rule_${Date.now()}`,
                naturalPhrase: `Cuando gastes en ${parsed.conditionValue} → ${parsed.targetCategoryName}`,
                ...parsed,
                isActive: true,
            }

            const updated = [newRule, ...currentRules].slice(0, 50)
            await supabase.auth.updateUser({
                data: {
                    ...(user.user_metadata || {}),
                    memory_rules: updated,
                },
            })

            return NextResponse.json({
                reply: `¡Listo, ${firstName}! ✨ Guardé esta regla en tu **Memoria**:\n\n• **Cuando:** Comercio contiene **"${parsed.conditionValue}"**\n• **Entonces:** Categorizar en **${parsed.targetCategoryName}** (aplicar automáticamente)\n\nDe ahora en adelante, cada vez que detecte ese gasto en tu correo o lo registres, se ordenará solo.`,
                actionType: "RULE_CREATED",
                createdRule: newRule,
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

        // 4. Parse & Execute Quick Conversational Expense ("Gasté 45 en Uber", "34 soles en Starbucks")
        const quickTxMatch = text.match(
            /(?:gast[eé]|pagu[eé]|compr[eé]|anota|registra)?\s*(?:s\/\.?\s*)?(\d+(?:\.\d{1,2})?)\s*(?:soles|pen|usd|d[oó]lares)?\s+(?:en|de|por|a)\s+([a-zA-Z0-9ÁÉÍÓÚÑáéíóúñ\s]{2,40})/i
        )
        if (quickTxMatch) {
            const amount = parseFloat(quickTxMatch[1])
            const vendor = quickTxMatch[2].trim()
            const currency = /usd|d[oó]lares|\$/i.test(text) ? "USD" : "PEN"
            const cat = inferCategoryFromText(vendor, text)

            const [{ data: accs }, { data: expCats }] = await Promise.all([
                supabase
                    .from("accounts")
                    .select("id, name, currency_code")
                    .eq("user_id", user.id)
                    .eq("is_active", true)
                    .limit(1),
                supabase
                    .from("expense_categories")
                    .select("id, name")
                    .or(`user_id.is.null,user_id.eq.${user.id}`),
            ])

            let targetAcc = accs?.[0]
            if (!targetAcc) {
                const { data: createdAcc } = await supabase
                    .from("accounts")
                    .insert({
                        user_id: user.id,
                        name: "Efectivo / Principal",
                        account_type: "CASH",
                        currency_code: currency,
                        initial_balance: 0,
                        current_balance: 0,
                        icon: "wallet",
                        color: "#7C3AED",
                        is_active: true,
                    })
                    .select("id, name, currency_code")
                    .single()
                targetAcc = createdAcc || undefined
            }

            if (targetAcc) {
                const matchedCat = (expCats || []).find((c: any) =>
                    String(c.name || "")
                        .toLowerCase()
                        .includes(cat.name.toLowerCase())
                )
                await TransactionService.processTransaction(supabase, {
                    userId: user.id,
                    type: "EXPENSE",
                    accountId: targetAcc.id,
                    amount,
                    currency,
                    transactionDate: new Date().toISOString(),
                    description: vendor.toUpperCase(),
                    notes: `Registrado con Lumio AI: "${text}"`,
                    categoryId: matchedCat?.id || expCats?.[0]?.id,
                    tags: ["Personal", "Lumio AI"],
                    metadata: { mode: "AI_CHAT" },
                })

                return NextResponse.json({
                    reply: `¡Anotado al toque, ${firstName}! ✅\n\n• **Comercio:** ${vendor.toUpperCase()}\n• **Monto:** ${currency === "USD" ? "USD " : "S/ "}${amount.toFixed(2)}\n• **Categoría:** ${cat.name}\n• **Cuenta:** ${targetAcc.name}\n\nYa puedes verlo reflejado en tu inicio y en **Movimientos**.`,
                    actionType: "TX_CREATED",
                })
            }
        }

        // 5. Analyze real spending from database
        const now = new Date()
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
        const { data: monthTxs } = await supabase
            .from("transactions")
            .select("amount, currency_code, transaction_type, description, transaction_date")
            .eq("user_id", user.id)
            .gte("transaction_date", monthStart)
            .order("transaction_date", { ascending: false })
            .limit(100)

        const expenses = (monthTxs || []).filter((t) => t.transaction_type === "EXPENSE")
        const totalPen = expenses
            .filter((t) => (t.currency_code || "PEN") === "PEN")
            .reduce((s, t) => s + Number(t.amount || 0), 0)

        const byVendor = new Map<string, number>()
        for (const t of expenses) {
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
