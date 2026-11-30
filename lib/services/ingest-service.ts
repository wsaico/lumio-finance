import type { SupabaseClient } from "@supabase/supabase-js"
import { TransactionService } from "@/lib/services/transaction-service"
import { buildSourceKey, findByName, pickAccount, pickCardPayment } from "@/lib/ingest/rules"

export interface IngestInput {
    userId: string
    source: "EMAIL" | "CHAT"
    /** Identificador del origen (id del correo). Hace la ingesta idempotente. */
    externalId?: string | null
    type: "EXPENSE" | "INCOME" | "CARD_PAYMENT"
    amount: number
    currency: string
    date: string
    description: string
    notes?: string
    category: { name: string; icon?: string; color?: string }
    tags?: string[]
    metadata?: Record<string, unknown>
    profileScope?: "PERSONAL" | "BUSINESS"
    accountHint?: { cardLastFour?: string | null; bankId?: string | null }
    /** Cuenta elegida por el usuario (dictado o chat). Manda sobre la deducción. */
    accountId?: string | null
    /** Usar cualquier cuenta (no tarjeta) de la misma moneda si no hay coincidencia. */
    allowAccountFallback?: boolean
    /** Si no hay cuenta, crear esta. */
    createAccount?: Record<string, unknown>
}

export type IngestResult =
    | { status: "created"; accountName: string }
    | { status: "duplicate" }
    | { status: "needs_review"; reason: string }

async function alreadyIngested(supabase: SupabaseClient, userId: string, field: string, value: string) {
    const { data, error } = await supabase
        .from("transactions")
        .select("id")
        .eq("user_id", userId)
        .eq(`metadata->>${field}`, value)
        .limit(1)
    if (error) throw error
    return Boolean(data?.length)
}

async function resolveCategoryId(supabase: SupabaseClient, input: IngestInput) {
    const table = input.type === "INCOME" ? "income_categories" : "expense_categories"
    const { data: categories } = await supabase
        .from(table)
        .select("id, name")
        .or(`user_id.is.null,user_id.eq.${input.userId}`)
    const matched = findByName(categories || [], input.category.name)
    if (matched) return matched.id as string

    const { data: created } = await supabase
        .from(table)
        .insert({
            user_id: input.userId,
            name: input.category.name,
            icon: input.category.icon || "tag",
            color: input.category.color || "#0032A8",
        })
        .select("id")
        .single()
    return (created?.id || categories?.[0]?.id) as string | undefined
}

/** Punto único de registro para las capturas automáticas (correo y chat). */
export async function ingestTransaction(
    supabase: SupabaseClient,
    input: IngestInput
): Promise<IngestResult> {
    const amount = Math.round(Number(input.amount) * 100) / 100
    if (!Number.isFinite(amount) || amount <= 0) {
        return { status: "needs_review", reason: "Monto inválido" }
    }
    const date = new Date(input.date)
    if (Number.isNaN(date.getTime())) {
        return { status: "needs_review", reason: "Fecha inválida" }
    }
    const currency = (input.currency || "PEN").toUpperCase()

    const sourceKey = buildSourceKey(input.source, input.externalId)
    if (sourceKey) {
        const duplicated =
            (await alreadyIngested(supabase, input.userId, "sourceKey", sourceKey)) ||
            // Movimientos importados antes de existir sourceKey
            (input.source === "EMAIL" &&
                (await alreadyIngested(supabase, input.userId, "externalEmailId", input.externalId!)))
        if (duplicated) return { status: "duplicate" }
    }

    const { data: accounts, error: accountsError } = await supabase
        .from("accounts")
        .select("id, name, bank_name, account_type, currency_code, last_four_digits")
        .eq("user_id", input.userId)
        .eq("is_active", true)
    if (accountsError) throw accountsError

    const hint = { currency, ...input.accountHint }
    let account: { id: string; name?: string | null } | null = null
    let transferToAccountId: string | undefined

    if (input.type === "CARD_PAYMENT") {
        const pair = pickCardPayment(accounts || [], hint)
        if (!pair) {
            return {
                status: "needs_review",
                reason: "Pago de tarjeta: no se identificó la cuenta de origen y la tarjeta. Regístralo como transferencia.",
            }
        }
        account = pair.source
        transferToAccountId = pair.card.id
    } else {
        account =
            (input.accountId ? (accounts || []).find((a) => a.id === input.accountId) : null) ||
            pickAccount(accounts || [], hint, { allowFallback: input.allowAccountFallback })
        if (!account && input.createAccount) {
            const { data: created, error } = await supabase
                .from("accounts")
                .insert({ ...input.createAccount, user_id: input.userId, currency_code: currency })
                .select("id, name")
                .single()
            if (error) throw error
            account = created
        }
    }
    if (!account) {
        return { status: "needs_review", reason: `No hay una cuenta en ${currency} para este movimiento` }
    }

    const isTransfer = input.type === "CARD_PAYMENT"
    try {
        await TransactionService.processTransaction(supabase, {
            userId: input.userId,
            type: isTransfer ? "TRANSFER" : input.type === "INCOME" ? "INCOME" : "EXPENSE",
            accountId: account.id,
            transferToAccountId,
            amount,
            currency,
            transactionDate: date.toISOString(),
            description: input.description,
            notes: input.notes,
            categoryId: isTransfer ? undefined : await resolveCategoryId(supabase, input),
            tags: input.tags,
            profileScope: input.profileScope === "BUSINESS" ? "BUSINESS" : undefined,
            metadata: { ...input.metadata, ...(sourceKey ? { sourceKey } : {}) },
        })
    } catch (error: any) {
        // Índice único: otra petición registró el mismo origen a la vez
        if (error?.code === "23505" && sourceKey) return { status: "duplicate" }
        throw error
    }

    return { status: "created", accountName: account.name || "Cuenta" }
}
