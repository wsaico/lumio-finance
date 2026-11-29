import type { SupabaseClient } from "@supabase/supabase-js"
import { PERU_BANK_EMAIL_CATALOG, type ExtractedBankEmailTx } from "@/lib/server/bank-email-parser"
import type { IngestInput } from "@/lib/services/ingest-service"

function mapDbPendingRow(row: any): ExtractedBankEmailTx {
    return {
        id: row.id,
        externalEmailId: row.external_email_id || row.id,
        bankId: row.bank_id || "other",
        bankName: row.bank_name || "Banco",
        vendor: row.vendor || "Comercio",
        description: row.description || "",
        amount: Number(row.amount || 0),
        currencyCode: row.currency_code === "USD" ? "USD" : "PEN",
        transactionType:
            row.transaction_type === "INCOME" || row.transaction_type === "CARD_PAYMENT"
                ? row.transaction_type
                : "EXPENSE",
        cardLastFour: row.card_last_four || null,
        sourceLabel: row.source_label || row.bank_name || "Banco",
        suggestedCategoryName: row.suggested_category_name || "Otros",
        suggestedCategoryColor: row.suggested_category_color || "#0032A8",
        suggestedCategoryIcon: row.suggested_category_icon || "tag",
        profileScope: row.profile_scope === "BUSINESS" ? "BUSINESS" : "PERSONAL",
        transactionDate: row.transaction_date || row.created_at || new Date().toISOString(),
    }
}

export async function listPending(supabase: SupabaseClient, userId: string) {
    const { data, error } = await supabase
        .from("pending_email_transactions")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "PENDING")
        .order("transaction_date", { ascending: false })
        .limit(100)
    if (error) throw error
    return (data || []).map(mapDbPendingRow)
}

/** Inserta como pendientes; nunca revive una fila ya aprobada o rechazada. */
export async function savePending(supabase: SupabaseClient, userId: string, items: ExtractedBankEmailTx[]) {
    if (items.length === 0) return
    const { error } = await supabase.from("pending_email_transactions").upsert(
        items.map((tx) => ({
            user_id: userId,
            external_email_id: tx.externalEmailId,
            bank_id: tx.bankId,
            bank_name: tx.bankName,
            vendor: tx.vendor,
            description: tx.description,
            amount: tx.amount,
            currency_code: tx.currencyCode,
            transaction_type: tx.transactionType,
            card_last_four: tx.cardLastFour,
            source_label: tx.sourceLabel,
            suggested_category_name: tx.suggestedCategoryName,
            suggested_category_color: tx.suggestedCategoryColor,
            suggested_category_icon: tx.suggestedCategoryIcon,
            profile_scope: tx.profileScope,
            transaction_date: tx.transactionDate,
            status: "PENDING",
        })),
        { onConflict: "user_id,external_email_id", ignoreDuplicates: true }
    )
    if (error) throw error
}

export async function setPendingStatus(
    supabase: SupabaseClient,
    userId: string,
    externalIds: string[],
    status: "APPROVED" | "REJECTED"
) {
    if (externalIds.length === 0) return
    const { error } = await supabase
        .from("pending_email_transactions")
        .update({ status })
        .eq("user_id", userId)
        .in("external_email_id", externalIds)
    if (error) throw error
}

export function emailIngestInput(
    userId: string,
    tx: ExtractedBankEmailTx,
    mode: "EMAIL_AUTO" | "HANDS_FREE_CRON" | "EMAIL_FORWARD"
): IngestInput {
    return {
        userId,
        source: "EMAIL",
        externalId: tx.externalEmailId,
        type: tx.transactionType,
        amount: tx.amount,
        currency: tx.currencyCode,
        date: tx.transactionDate,
        description: tx.vendor || tx.description,
        notes: tx.description || `Detectado en correo de ${tx.bankName}`,
        category: {
            name: tx.suggestedCategoryName || "Otros",
            icon: tx.suggestedCategoryIcon,
            color: tx.suggestedCategoryColor,
        },
        tags: [tx.profileScope === "BUSINESS" ? "Empresa" : "Personal", tx.sourceLabel],
        profileScope: tx.profileScope,
        accountHint: { cardLastFour: tx.cardLastFour, bankId: tx.bankId },
        metadata: {
            mode,
            externalEmailId: tx.externalEmailId,
            bankId: tx.bankId,
            sourceLabel: tx.sourceLabel,
            cardLastFour: tx.cardLastFour,
            profileScope: tx.profileScope,
        },
    }
}

export function newAccountForEmail(tx: ExtractedBankEmailTx) {
    const bank = PERU_BANK_EMAIL_CATALOG.find((b) => b.id === tx.bankId)
    const isWallet = tx.bankId === "yape" || tx.bankId === "plin"
    const base = bank?.shortName || tx.sourceLabel || "Cuenta Bancaria"
    return {
        name: tx.cardLastFour ? `${base} ••${tx.cardLastFour}` : base,
        account_type: isWallet ? "DIGITAL" : "BANK",
        initial_balance: 0,
        current_balance: 0,
        bank_name: bank?.name || tx.bankName,
        last_four_digits: tx.cardLastFour || null,
        icon: isWallet ? "smartphone" : "credit-card",
        color: bank?.color || "#0032A8",
        is_active: true,
        include_in_total: true,
    }
}
