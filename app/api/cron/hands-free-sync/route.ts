export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { google } from "googleapis"
import { createClient as createAdminClient } from "@supabase/supabase-js"
import { createClient as createServerClient } from "@/lib/supabase/server"
import { getGoogleOAuthClientForUser } from "@/lib/google-drive"
import {
    PERU_BANK_EMAIL_CATALOG,
    parseBankEmailDeterministic,
    parseBankEmailWithGemini,
    applyMemoryRulesToExtractedTx,
    type MemoryRuleRecord,
} from "@/lib/server/bank-email-parser"
import { TransactionService } from "@/lib/services/transaction-service"

function decodeBase64Url(input: string): string {
    try {
        return Buffer.from(input.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf-8")
    } catch {
        return ""
    }
}

function extractBodyText(payload: any): string {
    if (!payload) return ""
    if (payload.body?.data) return decodeBase64Url(payload.body.data)
    if (Array.isArray(payload.parts)) {
        for (const p of payload.parts) {
            if (p.mimeType === "text/plain" && p.body?.data) return decodeBase64Url(p.body.data)
        }
        for (const p of payload.parts) {
            if (p.mimeType === "text/html" && p.body?.data) {
                return decodeBase64Url(p.body.data)
                    .replace(/<style[\s\S]*?<\/style>/gi, " ")
                    .replace(/<[^>]+>/g, " ")
                    .replace(/\s+/g, " ")
            }
        }
    }
    return ""
}

export async function GET(req: Request) {
    const authHeader = req.headers.get("authorization")
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
        if (process.env.NODE_ENV === "production") {
            return new NextResponse("Unauthorized", { status: 401 })
        }
    }

    try {
        const supabase =
            process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
                ? createAdminClient(
                      process.env.NEXT_PUBLIC_SUPABASE_URL,
                      process.env.SUPABASE_SERVICE_ROLE_KEY,
                      { auth: { persistSession: false } }
                  )
                : await createServerClient()

        // Find users with Google tokens connected
        const { data: tokenRows } = await supabase
            .from("google_tokens")
            .select("user_id")
            .limit(100)

        const userIds: string[] = Array.from(
            new Set<string>((tokenRows || []).map((t: any) => String(t.user_id)).filter(Boolean))
        )
        let usersProcessed = 0
        let transactionsRecorded = 0
        let summariesSent = 0

        for (const userId of userIds) {
            const { data: profile } = await supabase
                .from("profiles")
                .select("hands_free_mode, selected_banks, custom_bank_emails, timezone")
                .eq("id", userId)
                .maybeSingle()

            if (!profile?.hands_free_mode) continue

            const oauthClient = await getGoogleOAuthClientForUser(userId, supabase).catch(() => null)
            if (!oauthClient) continue

            usersProcessed++
            const selectedBanks: string[] = Array.isArray(profile.selected_banks)
                ? profile.selected_banks
                : ["bcp", "interbank", "bbva", "scotiabank", "yape", "plin"]
            const customSenders: string[] = Array.isArray(profile.custom_bank_emails)
                ? profile.custom_bank_emails
                : []

            // Load active memory rules
            const { data: dbRules } = await supabase
                .from("memory_rules")
                .select("*")
                .eq("user_id", userId)
                .eq("is_active", true)

            const rules: MemoryRuleRecord[] = (dbRules || []).map((r: any) => ({
                id: r.id,
                naturalPhrase: r.natural_phrase || "",
                conditionField: r.condition_field,
                conditionOperator: r.condition_operator,
                conditionValue: r.condition_value,
                targetCategoryId: r.target_category_id,
                targetCategoryName: r.target_category_name || "Otros",
                targetProfile: r.target_profile || "UNDEFINED",
                autoApply: Boolean(r.auto_apply),
                isActive: true,
            }))

            const gmail = google.gmail({ version: "v1", auth: oauthClient })
            const senders = Array.from(
                new Set([
                    ...PERU_BANK_EMAIL_CATALOG.filter((b) => selectedBanks.includes(b.id)).flatMap(
                        (b) => b.senders
                    ),
                    ...customSenders,
                ])
            )
            const query =
                senders.length > 0
                    ? `(${senders.map((s) => `from:${s}`).join(" OR ")}) newer_than:2d`
                    : "(BCP OR Interbank OR BBVA OR Scotiabank OR Yape OR Plin) newer_than:2d"

            const listRes = await gmail.users.messages.list({
                userId: "me",
                q: query,
                maxResults: 20,
            })

            const { data: userAccounts } = await supabase
                .from("accounts")
                .select("id, name, bank_name, last_four_digits, currency_code")
                .eq("user_id", userId)
                .eq("is_active", true)

            const { data: expCats } = await supabase
                .from("expense_categories")
                .select("id, name")
                .or(`user_id.is.null,user_id.eq.${userId}`)

            const fallbackAcc = userAccounts?.[0]
            if (!fallbackAcc) continue

            let userDayCount = 0
            let userDayTotalPen = 0

            for (const msg of listRes.data.messages || []) {
                if (!msg.id) continue

                // Deduplicate against already recorded email transactions
                const { data: existing } = await supabase
                    .from("transactions")
                    .select("id")
                    .eq("user_id", userId)
                    .eq("metadata->>externalEmailId", msg.id)
                    .maybeSingle()

                if (existing) continue

                const detail = await gmail.users.messages.get({
                    userId: "me",
                    id: msg.id,
                    format: "full",
                })
                const headers = detail.data.payload?.headers || []
                const from = headers.find((h) => h.name?.toLowerCase() === "from")?.value || ""
                const subject =
                    headers.find((h) => h.name?.toLowerCase() === "subject")?.value || ""
                const dateHdr = headers.find((h) => h.name?.toLowerCase() === "date")?.value || ""
                const dateIso = dateHdr ? new Date(dateHdr).toISOString() : new Date().toISOString()
                const bodyText = extractBodyText(detail.data.payload) || detail.data.snippet || ""

                let parsed = parseBankEmailDeterministic({
                    messageId: msg.id,
                    from,
                    subject,
                    bodyText,
                    dateIso,
                })
                if (!parsed && bodyText.length > 20) {
                    parsed = await parseBankEmailWithGemini({
                        messageId: msg.id,
                        from,
                        subject,
                        bodyText,
                        dateIso,
                    })
                }
                if (!parsed) continue

                const enriched = applyMemoryRulesToExtractedTx(parsed, rules)
                const matchedAcc =
                    (userAccounts || []).find(
                        (a: any) =>
                            (enriched.cardLastFour &&
                                String(a.last_four_digits) === enriched.cardLastFour) ||
                            String(a.name || "")
                                .toLowerCase()
                                .includes(enriched.bankId.toLowerCase())
                    ) || fallbackAcc

                const matchedCat = (expCats || []).find((c: any) =>
                    String(c.name || "")
                        .toLowerCase()
                        .includes(enriched.suggestedCategoryName.toLowerCase())
                )

                await TransactionService.processTransaction(supabase, {
                    userId,
                    type: enriched.transactionType === "INCOME" ? "INCOME" : "EXPENSE",
                    accountId: matchedAcc.id,
                    amount: enriched.amount,
                    currency: enriched.currencyCode,
                    transactionDate: enriched.transactionDate,
                    description: enriched.vendor,
                    notes: enriched.description,
                    categoryId: matchedCat?.id || expCats?.[0]?.id,
                    tags: [
                        enriched.profileScope === "BUSINESS" ? "Empresa" : "Personal",
                        enriched.sourceLabel,
                    ],
                    metadata: {
                        mode: "HANDS_FREE_CRON",
                        externalEmailId: enriched.externalEmailId,
                        bankId: enriched.bankId,
                        sourceLabel: enriched.sourceLabel,
                        profileScope: enriched.profileScope,
                    },
                })

                transactionsRecorded++
                userDayCount++
                if (enriched.currencyCode === "PEN" && enriched.transactionType === "EXPENSE") {
                    userDayTotalPen += enriched.amount
                }
            }

            // Send 9:00 PM local daily summary notification if new items were recorded
            const nowUtcHour = new Date().getUTCHours()
            const isEveningWindow = nowUtcHour === 2 || userDayCount > 0 // 21:00 America/Lima = 02:00 UTC
            if (isEveningWindow && userDayCount > 0) {
                await supabase.from("notifications").insert({
                    user_id: userId,
                    type: "INFO",
                    title: "Resumen diario · Modo Manos Libres",
                    message: `Hoy Lumio registró automáticamente ${userDayCount} ${userDayCount === 1 ? "movimiento" : "movimientos"} desde tu correo (S/ ${userDayTotalPen.toFixed(2)}).`,
                    data: {
                        module: "transactions",
                        actionUrl: "/dashboard/transactions",
                        handsFreeSummary: true,
                    },
                })
                summariesSent++
            }
        }

        return NextResponse.json({
            success: true,
            usersProcessed,
            transactionsRecorded,
            summariesSent,
        })
    } catch (error: any) {
        if (
            error &&
            (error.digest === "DYNAMIC_SERVER_USAGE" ||
                String(error).includes("Dynamic server usage"))
        ) {
            throw error
        }
        console.error("[CRON_HANDS_FREE_SYNC]", error)
        return NextResponse.json({ error: error?.message || "Internal Error" }, { status: 500 })
    }
}
