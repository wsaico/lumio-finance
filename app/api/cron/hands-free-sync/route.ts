export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { createClient as createAdminClient } from "@supabase/supabase-js"
import { isAuthorizedCronRequest } from "@/lib/server/cron-auth"
import { getGoogleOAuthClientForUser } from "@/lib/google-drive"
import { applyMemoryRulesToExtractedTx } from "@/lib/server/bank-email-parser"
import { fetchBankEmails, GMAIL_SCOPE } from "@/lib/server/gmail-bank"
import { loadActiveRules } from "@/lib/server/memory-rules"
import { emailIngestInput, savePending, setPendingStatus } from "@/lib/server/email-pending"
import { ingestTransaction } from "@/lib/services/ingest-service"

const DEFAULT_BANKS = ["bcp", "interbank", "bbva", "scotiabank", "yape", "plin"]

export async function GET(req: Request) {
    if (!isAuthorizedCronRequest(req)) {
        return new NextResponse("Unauthorized", { status: 401 })
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !serviceKey) {
        return NextResponse.json({ error: "Falta SUPABASE_SERVICE_ROLE_KEY" }, { status: 500 })
    }

    try {
        const supabase = createAdminClient(url, serviceKey, { auth: { persistSession: false } })

        // Solo cuentas que autorizaron Gmail
        const { data: tokenRows, error: tokenError } = await supabase
            .from("google_tokens")
            .select("user_id")
            .like("scope", `%${GMAIL_SCOPE}%`)
            .limit(100)
        if (tokenError) throw tokenError

        let usersProcessed = 0
        let usersFailed = 0
        let transactionsRecorded = 0
        let summariesSent = 0

        for (const userId of new Set((tokenRows || []).map((t) => String(t.user_id)))) {
            try {
                const { data: profile } = await supabase
                    .from("profiles")
                    .select("hands_free_mode, selected_banks, custom_bank_emails")
                    .eq("id", userId)
                    .maybeSingle()
                if (!profile?.hands_free_mode) continue

                const auth = await getGoogleOAuthClientForUser(userId, supabase)
                if (!auth) continue
                usersProcessed++

                const emails = await fetchBankEmails(auth, {
                    selectedBanks: profile.selected_banks || DEFAULT_BANKS,
                    customSenders: profile.custom_bank_emails || [],
                    newerThan: "2d",
                    maxResults: 50,
                    // Lo aprobado o rechazado no se vuelve a procesar
                    skip: async (ids) => {
                        const { data, error } = await supabase
                            .from("pending_email_transactions")
                            .select("external_email_id")
                            .eq("user_id", userId)
                            .neq("status", "PENDING")
                            .in("external_email_id", ids)
                        if (error) throw error
                        return new Set((data || []).map((r) => String(r.external_email_id)))
                    },
                })

                const rules = await loadActiveRules(supabase, userId)
                let userCount = 0
                let userTotalPen = 0

                for (const email of emails) {
                    const tx = applyMemoryRulesToExtractedTx(email, rules)
                    // Se guarda la fila para recordar la decisión en próximas ejecuciones
                    await savePending(supabase, userId, [tx])
                    // Una regla sin "aplicar automáticamente" pide revisión
                    if (tx.matchedRuleId && !tx.autoApprovedByRule) continue

                    const result = await ingestTransaction(supabase, {
                        ...emailIngestInput(userId, tx, "HANDS_FREE_CRON"),
                        allowAccountFallback: true,
                    })
                    if (result.status === "needs_review") continue
                    await setPendingStatus(supabase, userId, [tx.externalEmailId], "APPROVED")
                    if (result.status !== "created") continue
                    transactionsRecorded++
                    userCount++
                    if (tx.currencyCode === "PEN" && tx.transactionType === "EXPENSE") {
                        userTotalPen += tx.amount
                    }
                }

                if (userCount > 0) {
                    await supabase.from("notifications").insert({
                        user_id: userId,
                        type: "INFO",
                        title: "Resumen diario · Modo Manos Libres",
                        message: `Hoy Lumio registró automáticamente ${userCount} ${userCount === 1 ? "movimiento" : "movimientos"} desde tu correo (S/ ${userTotalPen.toFixed(2)}).`,
                        data: {
                            module: "transactions",
                            actionUrl: "/dashboard/transactions",
                            handsFreeSummary: true,
                        },
                    })
                    summariesSent++
                }
            } catch (userError) {
                // El fallo de una cuenta no detiene a las demás
                usersFailed++
                console.error("[CRON_HANDS_FREE_SYNC_USER]", userId, userError)
            }
        }

        return NextResponse.json({
            success: true,
            usersProcessed,
            usersFailed,
            transactionsRecorded,
            summariesSent,
        })
    } catch (error: any) {
        if (
            error?.digest === "DYNAMIC_SERVER_USAGE" ||
            String(error).includes("Dynamic server usage")
        ) {
            throw error
        }
        console.error("[CRON_HANDS_FREE_SYNC]", error)
        return NextResponse.json({ error: "Internal Error" }, { status: 500 })
    }
}
