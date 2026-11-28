export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import type { ExtractedBankEmailTx } from "@/lib/server/bank-email-parser"
import { ingestTransaction } from "@/lib/services/ingest-service"
import {
    emailIngestInput,
    listPending,
    newAccountForEmail,
    setPendingStatus,
} from "@/lib/server/email-pending"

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
        const requestedIds = items.map((i) => i.externalEmailId || i.id).filter(Boolean)

        if (action === "discard_all") {
            const { error } = await supabase
                .from("pending_email_transactions")
                .update({ status: "REJECTED" })
                .eq("user_id", user.id)
                .eq("status", "PENDING")
            if (error) throw error
            return NextResponse.json({ imported: 0 })
        }

        if (action === "reject") {
            await setPendingStatus(supabase, user.id, requestedIds, "REJECTED")
            return NextResponse.json({ rejected: requestedIds.length })
        }

        // El servidor manda: del cliente solo se aceptan las ediciones permitidas
        const pending = new Map(
            (await listPending(supabase, user.id)).map((p) => [p.externalEmailId, p])
        )
        let imported = 0
        let duplicates = 0
        const needsReview: { vendor: string; reason: string }[] = []

        for (const item of items) {
            const stored = pending.get(item.externalEmailId || item.id)
            if (!stored) {
                duplicates++
                continue
            }
            const tx: ExtractedBankEmailTx = {
                ...stored,
                vendor: String(item.vendor || stored.vendor).trim(),
                amount: Number(item.amount) > 0 ? Number(item.amount) : stored.amount,
                suggestedCategoryName: String(
                    item.suggestedCategoryName || stored.suggestedCategoryName
                ).trim(),
                profileScope: item.profileScope === "BUSINESS" ? "BUSINESS" : "PERSONAL",
            }
            const result = await ingestTransaction(supabase, {
                ...emailIngestInput(user.id, tx, "EMAIL_AUTO"),
                createAccount: newAccountForEmail(tx),
            })
            if (result.status === "needs_review") {
                needsReview.push({ vendor: tx.vendor, reason: result.reason })
                continue
            }
            if (result.status === "created") imported++
            else duplicates++
            // Marcar de inmediato: un fallo posterior no deja lo ya importado como pendiente
            await setPendingStatus(supabase, user.id, [tx.externalEmailId], "APPROVED")
        }

        return NextResponse.json({ imported, duplicates, needsReview })
    } catch (error: any) {
        if (
            error?.digest === "DYNAMIC_SERVER_USAGE" ||
            String(error).includes("Dynamic server usage")
        ) {
            throw error
        }
        console.error("[EMAIL_SYNC_APPROVE_ERROR]", error)
        return NextResponse.json({ error: "No se pudieron importar las transacciones" }, { status: 500 })
    }
}
