export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { TransactionService } from "@/lib/services/transaction-service"
import { PERU_BANK_EMAIL_CATALOG, type ExtractedBankEmailTx } from "@/lib/server/bank-email-parser"

export async function POST(req: Request) {
    try {
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: "No autorizado" }, { status: 401 })
        }

        const body = await req.json()
        const action: "bulk_import" | "approve" | "reject" | "discard_all" =
            body?.action || "bulk_import"
        const items: ExtractedBankEmailTx[] = Array.isArray(body?.items)
            ? body.items
            : body?.item
              ? [body.item]
              : []

        if (action === "discard_all") {
            const { error: dbErr } = await supabase
                .from("pending_email_transactions")
                .update({ status: "REJECTED" })
                .eq("user_id", user.id)
                .eq("status", "PENDING")

            if (dbErr) {
                await supabase.auth
                    .updateUser({
                        data: { ...(user.user_metadata || {}), pending_email_tx: [] },
                    })
                    .catch(() => null)
            }
            return NextResponse.json({ imported: 0, remainingPending: [] })
        }

        if (action === "reject") {
            const extIds = items.map((i) => i.externalEmailId || i.id).filter(Boolean)
            const { error: dbErr } = await supabase
                .from("pending_email_transactions")
                .update({ status: "REJECTED" })
                .eq("user_id", user.id)
                .in("external_email_id", extIds)

            if (dbErr) {
                const currentPending: ExtractedBankEmailTx[] = Array.isArray(
                    user.user_metadata?.pending_email_tx
                )
                    ? user.user_metadata.pending_email_tx
                    : []
                const rejectSet = new Set(extIds)
                const nextPending = currentPending.filter(
                    (p) => !rejectSet.has(p.externalEmailId) && !rejectSet.has(p.id)
                )
                await supabase.auth
                    .updateUser({
                        data: { ...(user.user_metadata || {}), pending_email_tx: nextPending },
                    })
                    .catch(() => null)
            }
            return NextResponse.json({ rejected: items.length })
        }

        // Load user accounts & categories
        const [{ data: existingAccounts }, { data: expCats }, { data: incCats }] =
            await Promise.all([
                supabase
                    .from("accounts")
                    .select("*")
                    .eq("user_id", user.id)
                    .eq("is_active", true),
                supabase
                    .from("expense_categories")
                    .select("id, name, icon, color")
                    .or(`user_id.is.null,user_id.eq.${user.id}`),
                supabase
                    .from("income_categories")
                    .select("id, name, icon, color")
                    .or(`user_id.is.null,user_id.eq.${user.id}`),
            ])

        const accountsPool: any[] = [...(existingAccounts || [])]
        const expenseCategoriesPool: any[] = [...(expCats || [])]
        const incomeCategoriesPool: any[] = [...(incCats || [])]

        async function resolveAccountForEmailTx(tx: ExtractedBankEmailTx) {
            const matched = accountsPool.find((acc) => {
                if (
                    tx.cardLastFour &&
                    acc.last_four_digits &&
                    String(acc.last_four_digits) === String(tx.cardLastFour)
                ) {
                    return true
                }
                const accName = String(acc.name || "").toLowerCase()
                const bankName = String(acc.bank_name || "").toLowerCase()
                const target = tx.sourceLabel.toLowerCase()
                return (
                    accName === target ||
                    accName.includes(tx.bankId.toLowerCase()) ||
                    bankName.includes(tx.bankId.toLowerCase())
                )
            })

            if (matched) return matched

            const bankDef = PERU_BANK_EMAIL_CATALOG.find((b) => b.id === tx.bankId)
            const accountType =
                tx.bankId === "yape" || tx.bankId === "plin" ? "DIGITAL" : "BANK"
            const newAccName = tx.cardLastFour
                ? `${bankDef?.shortName || tx.bankName} ••${tx.cardLastFour}`
                : bankDef?.shortName || tx.sourceLabel || "Cuenta Bancaria"

            const { data: createdAcc } = await supabase
                .from("accounts")
                .insert({
                    user_id: user!.id,
                    name: newAccName,
                    account_type: accountType,
                    currency_code: tx.currencyCode || "PEN",
                    initial_balance: 0,
                    current_balance: 0,
                    bank_name: bankDef?.name || tx.bankName,
                    last_four_digits: tx.cardLastFour || null,
                    icon: accountType === "DIGITAL" ? "smartphone" : "credit-card",
                    color: bankDef?.color || "#7C3AED",
                    is_active: true,
                    include_in_total: true,
                })
                .select("*")
                .single()

            if (createdAcc) {
                accountsPool.push(createdAcc)
                return createdAcc
            }
            return accountsPool[0]
        }

        async function resolveCategoryForEmailTx(tx: ExtractedBankEmailTx) {
            const isIncome = tx.transactionType === "INCOME"
            const pool = isIncome ? incomeCategoriesPool : expenseCategoriesPool
            const targetName = (tx.suggestedCategoryName || "Otros").trim().toLowerCase()

            const matched = pool.find(
                (c) =>
                    String(c.name || "").toLowerCase() === targetName ||
                    String(c.name || "").toLowerCase().includes(targetName)
            )
            if (matched) return matched.id

            const table = isIncome ? "income_categories" : "expense_categories"
            const { data: createdCat } = await supabase
                .from(table)
                .insert({
                    user_id: user!.id,
                    name: tx.suggestedCategoryName || "Otros",
                    icon: tx.suggestedCategoryIcon || "tag",
                    color: tx.suggestedCategoryColor || "#7C3AED",
                    is_active: true,
                    is_system: false,
                })
                .select("id, name, icon, color")
                .single()

            if (createdCat) {
                pool.push(createdCat)
                return createdCat.id
            }
            return pool[0]?.id
        }

        let importedCount = 0
        const approvedExtIds: string[] = []

        for (const tx of items) {
            const targetAccount = await resolveAccountForEmailTx(tx)
            if (!targetAccount) continue

            const categoryId = await resolveCategoryForEmailTx(tx)
            const txType = tx.transactionType === "INCOME" ? "INCOME" : "EXPENSE"

            await TransactionService.processTransaction(supabase, {
                userId: user.id,
                type: txType,
                accountId: targetAccount.id,
                amount: Number(tx.amount),
                currency: tx.currencyCode || "PEN",
                transactionDate: tx.transactionDate || new Date().toISOString(),
                description: tx.vendor || tx.description,
                notes: tx.description || `Detectado en correo de ${tx.bankName}`,
                categoryId,
                tags: [
                    tx.profileScope === "BUSINESS" ? "Empresa" : "Personal",
                    tx.sourceLabel,
                ],
                metadata: {
                    mode: "EMAIL_AUTO",
                    externalEmailId: tx.externalEmailId,
                    bankId: tx.bankId,
                    sourceLabel: tx.sourceLabel,
                    cardLastFour: tx.cardLastFour,
                    profileScope: tx.profileScope || "PERSONAL",
                },
            })

            importedCount++
            approvedExtIds.push(tx.externalEmailId || tx.id)
        }

        if (approvedExtIds.length > 0) {
            const { error: dbErr } = await supabase
                .from("pending_email_transactions")
                .update({ status: "APPROVED" })
                .eq("user_id", user.id)
                .in("external_email_id", approvedExtIds)

            if (dbErr) {
                const currentPending: ExtractedBankEmailTx[] = Array.isArray(
                    user.user_metadata?.pending_email_tx
                )
                    ? user.user_metadata.pending_email_tx
                    : []
                const approvedSet = new Set(approvedExtIds)
                const remainingPending = currentPending.filter(
                    (p) => !approvedSet.has(p.externalEmailId) && !approvedSet.has(p.id)
                )
                await supabase.auth
                    .updateUser({
                        data: { ...(user.user_metadata || {}), pending_email_tx: remainingPending },
                    })
                    .catch(() => null)
            }
        }

        return NextResponse.json({
            imported: importedCount,
        })
    } catch (error: any) {
        if (
            error &&
            (error.digest === "DYNAMIC_SERVER_USAGE" ||
                String(error).includes("Dynamic server usage"))
        ) {
            throw error
        }
        console.error("[EMAIL_SYNC_APPROVE_ERROR]", error)
        return NextResponse.json(
            { error: error?.message || "No se pudieron importar las transacciones" },
            { status: 500 }
        )
    }
}
