export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import * as z from "zod"
import { createClient } from "@/lib/supabase/server"
import { actionDraftSchema, buildProposal } from "@/lib/ai/actions"
import {
    expenseSchema,
    interpret,
    summarize,
    type ExpenseDraftData,
    type SpendingQuery,
} from "@/lib/ai/assistant"
import {
    applyMemoryRulesToExtractedTx,
    inferCategoryFromText,
    parseNaturalRuleToStructure,
} from "@/lib/server/bank-email-parser"
import { executeAction, findPaymentAccount } from "@/lib/server/chat-actions"
import { loadActiveRules } from "@/lib/server/memory-rules"
import { dictatedInstant, loadAssistantContext, resolveDictatedAccount } from "@/lib/server/assistant-context"
import { isRateLimited, parseAudio } from "@/lib/server/ai-guard"
import { ingestTransaction } from "@/lib/services/ingest-service"
import { getDayDateRangeInTimezone } from "@/lib/timezone"

const historySchema = z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().transform((t) => t.slice(0, 300)) }))
    .max(20)
    .transform((items) => items.slice(-4))
    .catch([])

const confirmSchema = z.discriminatedUnion("kind", [
    z.object({
        kind: z.literal("transaction"),
        draft: expenseSchema.extend({
            id: z.string().uuid(),
            accountId: z.string().uuid().nullable().optional(),
            profileScope: z.enum(["PERSONAL", "BUSINESS"]).default("PERSONAL"),
            documentKind: z.string().max(20).optional(),
            documentNumber: z.string().max(80).optional(),
            supplier: z.string().max(120).optional(),
        }),
    }),
    z.object({
        kind: z.literal("rule"),
        rule: z.object({
            naturalPhrase: z.string().max(300),
            conditionField: z.enum(["VENDOR", "CARD_DIGITS", "KEYWORD", "AMOUNT_GT", "AMOUNT_LT"]),
            conditionOperator: z.enum(["CONTAINS", "EQUALS", "GT", "LT"]),
            conditionValue: z.string().trim().min(1).max(60),
            targetCategoryName: z.string().trim().min(1).max(60),
            targetProfile: z.enum(["UNDEFINED", "PERSONAL", "BUSINESS"]),
        }),
    }),
    ...(["budget", "goal", "reminder", "account"] as const).map((kind) =>
        z.object({ kind: z.literal(kind), draft: actionDraftSchema })
    ),
])

type Supabase = Awaited<ReturnType<typeof createClient>>

async function confirmTransaction(
    supabase: Supabase,
    userId: string,
    draft: ExpenseDraftData & {
        id: string
        accountId?: string | null
        profileScope: "PERSONAL" | "BUSINESS"
        documentKind?: string
        documentNumber?: string
        supplier?: string
    }
) {
    const context = await loadAssistantContext(supabase, userId)
    const { count } = await supabase
        .from("accounts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)

    const result = await ingestTransaction(supabase, {
        userId,
        source: "CHAT",
        // Hace idempotente el botón "Registrar"
        externalId: draft.id,
        type: draft.type,
        amount: draft.amount,
        currency: draft.currency,
        date: dictatedInstant(draft.date, draft.time, context.today, context.timezone),
        accountId: draft.accountId,
        description: draft.description,
        notes: "Registrado con Kolqi AI",
        category: { name: draft.categoryName },
        tags: [draft.profileScope === "BUSINESS" ? "Empresa" : "Personal", "Kolqi AI"],
        profileScope: draft.profileScope,
        metadata: {
            mode: "AI_CHAT",
            documentKind: draft.documentKind,
            documentNumber: draft.documentNumber,
            supplier: draft.supplier,
        },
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
                  color: "#0032A8",
                  is_active: true,
              },
    })

    if (result.status === "needs_review") {
        return {
            actionType: "TX_NOT_CREATED",
            reply: `No lo registré: ${result.reason.toLowerCase()}. Crea la cuenta en **Dinero** y vuelve a intentarlo.`,
        }
    }
    if (result.status === "duplicate") {
        return { actionType: "TX_NOT_CREATED", reply: "Ese movimiento ya estaba registrado." }
    }
    return {
        actionType: "TX_CREATED",
        reply: `Registrado ✅ **${draft.description}** en la cuenta **${result.accountName}**.`,
    }
}

async function answerQuery(supabase: Supabase, userId: string, query: SpendingQuery) {
    const { today, timezone } = await loadAssistantContext(supabase, userId)
    const from = query.from || `${today.slice(0, 7)}-01`
    const to = query.to || today
    const range = (day: string) => {
        const [y, m, d] = day.split("-").map(Number)
        return getDayDateRangeInTimezone(y, m, d, timezone)
    }

    const categoryTable = query.type === "INCOME" ? "income_categories" : "expense_categories"
    const { data, error } = await supabase
        .from("transactions")
        .select(`amount, currency_code, description, metadata, transaction_type, transaction_date, loan_id, savings_goal_id, category:${categoryTable}(name)`)
        .eq("user_id", userId)
        .eq("transaction_type", query.type)
        .gte("transaction_date", range(from).startIso)
        .lte("transaction_date", range(to).endIso)
        .limit(1000)
    if (error) throw error

    const summary = summarize(
        (data || []).map((row: any) => ({ ...row, categoryName: row.category?.name })),
        query
    )
    const filter = [query.categoryName, query.vendor].filter(Boolean).join(" · ")
    const noun = query.type === "INCOME" ? "Ingresos" : "Gastos"
    const header = `**${noun}${filter ? ` (${filter})` : ""}** del ${from} al ${to}`

    if (summary.count === 0) return `${header}: no encontré movimientos.`
    return `${header}:\n\n• **Total:** ${summary.totals.join(" + ")} (${summary.count} movimientos)\n\n**Principales:**\n${summary.top.map((t, i) => `${i + 1}. ${t}`).join("\n")}`
}

export async function POST(req: Request) {
    try {
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

        const body = await req.json().catch(() => ({}))

        // 1. El usuario confirma una propuesta
        if (body?.confirm) {
            const parsed = confirmSchema.safeParse(body.confirm)
            if (!parsed.success) {
                return NextResponse.json({ error: "Propuesta inválida" }, { status: 400 })
            }
            if (parsed.data.kind === "transaction") {
                return NextResponse.json(await confirmTransaction(supabase, user.id, parsed.data.draft))
            }
            if (parsed.data.kind !== "rule") {
                const { today } = await loadAssistantContext(supabase, user.id)
                const draft = { ...(parsed.data as any).draft, kind: parsed.data.kind }
                return NextResponse.json(await executeAction(supabase, user.id, draft, today))
            }
            const rule = parsed.data.rule
            const { error } = await supabase.from("memory_rules").insert({
                user_id: user.id,
                natural_phrase: rule.naturalPhrase,
                condition_field: rule.conditionField,
                condition_operator: rule.conditionOperator,
                condition_value: rule.conditionValue,
                target_category_name: rule.targetCategoryName,
                target_profile: rule.targetProfile,
                auto_apply: true,
                is_active: true,
            })
            if (error) throw error
            return NextResponse.json({ actionType: "RULE_CREATED", reply: "Regla guardada en tu **Memoria** ✨" })
        }

        // 2. Mensaje nuevo (texto o audio)
        if (isRateLimited(user.id)) {
            return NextResponse.json({ reply: "Vas muy rápido. Espera un minuto y vuelve a intentarlo." }, { status: 429 })
        }
        const text = String(body?.message || "").trim().slice(0, 500)
        const audio = body?.audio ? parseAudio(body.audio) : null
        if (!text && !audio) {
            return NextResponse.json({ error: "Mensaje vacío o audio no admitido" }, { status: 400 })
        }

        const context = await loadAssistantContext(supabase, user.id)
        const result = await interpret({
            text: audio ? undefined : text,
            audio: audio || undefined,
            today: context.today,
            categories: context.categories,
            accounts: context.accounts.map((a) => a.name),
            currency: context.currency,
            history: historySchema.parse(body?.history ?? []),
        })
        const said = result.transcript || text
        const transcript = audio ? result.transcript : undefined

        if (result.intent === "register" && result.expense) {
            const expense = result.expense
            const account = resolveDictatedAccount(context.accounts, expense.accountName)
            const preset = inferCategoryFromText(expense.description, said)
            const withRules = applyMemoryRulesToExtractedTx(
                {
                    id: "chat",
                    externalEmailId: "",
                    bankId: "",
                    bankName: "",
                    vendor: expense.description,
                    description: said,
                    amount: expense.amount,
                    currencyCode: expense.currency === "USD" ? "USD" : "PEN",
                    transactionType: expense.type,
                    cardLastFour: null,
                    sourceLabel: "Kolqi AI",
                    suggestedCategoryName:
                        expense.categoryName === "Otros" ? preset.name : expense.categoryName,
                    suggestedCategoryColor: preset.color,
                    suggestedCategoryIcon: preset.icon,
                    profileScope: "PERSONAL",
                    transactionDate: new Date().toISOString(),
                },
                await loadActiveRules(supabase, user.id)
            )
            return NextResponse.json({
                actionType: "CONFIRM_TX",
                transcript,
                reply: "¿Lo registro así?",
                draft: {
                    ...expense,
                    id: crypto.randomUUID(),
                    date: expense.date || context.today,
                    time: expense.time || null,
                    // Lo que dijo y la cuenta suya que le corresponde (si se reconoce)
                    accountName: account?.accountName || expense.accountName || null,
                    accountId: account?.accountId || null,
                    categoryName: withRules.suggestedCategoryName,
                    profileScope: withRules.profileScope,
                },
            })
        }

        if (result.intent === "create" && result.create) {
            const account =
                result.create.kind === "reminder"
                    ? await findPaymentAccount(supabase, user.id, result.create.currency)
                    : null
            const built = buildProposal(result.create, {
                today: context.today,
                accountId: account?.id,
                accountName: account?.name,
            })
            if ("ask" in built) {
                return NextResponse.json({ actionType: "INFO", transcript, reply: built.ask })
            }
            return NextResponse.json({
                actionType: "CONFIRM_ACTION",
                transcript,
                reply: "¿Lo creo así?",
                proposal: built.proposal,
            })
        }

        if (result.intent === "rule") {
            const parsed =
                parseNaturalRuleToStructure(said) ||
                (result.rule
                    ? {
                          naturalPhrase: said,
                          conditionField: "VENDOR" as const,
                          conditionOperator: "CONTAINS" as const,
                          conditionValue: result.rule.conditionValue,
                          targetCategoryName: result.rule.categoryName,
                          targetProfile: result.rule.profile,
                          autoApply: true,
                      }
                    : null)
            if (parsed) {
                return NextResponse.json({
                    actionType: "CONFIRM_RULE",
                    transcript,
                    reply: `¿Guardo esta regla? Cuando aparezca **"${parsed.conditionValue}"**, categorizar en **${parsed.targetCategoryName}**.`,
                    rule: parsed,
                })
            }
        }

        if (result.intent === "query" && result.query) {
            return NextResponse.json({
                actionType: "ANALYSIS",
                transcript,
                reply: await answerQuery(supabase, user.id, result.query),
            })
        }

        return NextResponse.json({
            actionType: "INFO",
            transcript,
            reply:
                result.reply ||
                "Puedes decirme un gasto, preguntarme cuánto gastaste o pedirme crear un presupuesto, meta, recordatorio, cuenta o regla.",
        })
    } catch (error: any) {
        if (error?.digest === "DYNAMIC_SERVER_USAGE" || String(error).includes("Dynamic server usage")) {
            throw error
        }
        console.error("[KOLQI_AI_CHAT_ERROR]", error)
        return NextResponse.json({ error: "No se pudo procesar tu mensaje en Kolqi AI" }, { status: 500 })
    }
}
