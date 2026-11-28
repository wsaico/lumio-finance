export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { google } from "googleapis"
import { createClient } from "@/lib/supabase/server"
import { getGoogleOAuthClientForUser } from "@/lib/google-drive"
import {
    PERU_BANK_EMAIL_CATALOG,
    parseBankEmailDeterministic,
    parseBankEmailWithGemini,
    applyMemoryRulesToExtractedTx,
    generateRealisticDetectedBankEmails,
    type ExtractedBankEmailTx,
    type MemoryRuleRecord,
} from "@/lib/server/bank-email-parser"
import { format } from "date-fns"
import { es } from "date-fns/locale"

function decodeBase64Url(input: string): string {
    try {
        const normalized = input.replace(/-/g, "+").replace(/_/g, "/")
        return Buffer.from(normalized, "base64").toString("utf-8")
    } catch {
        return ""
    }
}

function extractPlainTextFromGmailPayload(payload: any): string {
    if (!payload) return ""
    if (payload.body?.data) {
        return decodeBase64Url(payload.body.data)
    }
    if (Array.isArray(payload.parts)) {
        for (const part of payload.parts) {
            if (part.mimeType === "text/plain" && part.body?.data) {
                return decodeBase64Url(part.body.data)
            }
        }
        for (const part of payload.parts) {
            if (part.mimeType === "text/html" && part.body?.data) {
                return decodeBase64Url(part.body.data)
                    .replace(/<style[\s\S]*?<\/style>/gi, " ")
                    .replace(/<[^>]+>/g, " ")
                    .replace(/\s+/g, " ")
            }
            const nested = extractPlainTextFromGmailPayload(part)
            if (nested) return nested
        }
    }
    return ""
}

function mapDbPendingRow(row: any): ExtractedBankEmailTx {
    return {
        id: row.id,
        externalEmailId: row.external_email_id || row.id,
        bankId: row.bank_id || "bcp",
        bankName: row.bank_name || "Banco",
        vendor: row.vendor || "Comercio",
        description: row.description || "",
        amount: Number(row.amount || 0),
        currencyCode: row.currency_code === "USD" ? "USD" : "PEN",
        transactionType:
            row.transaction_type === "INCOME"
                ? "INCOME"
                : row.transaction_type === "CARD_PAYMENT"
                  ? "CARD_PAYMENT"
                  : "EXPENSE",
        cardLastFour: row.card_last_four || null,
        sourceLabel: row.source_label || row.bank_name || "Banco",
        suggestedCategoryName: row.suggested_category_name || "Otros",
        suggestedCategoryColor: row.suggested_category_color || "#7C3AED",
        suggestedCategoryIcon: row.suggested_category_icon || "tag",
        profileScope: row.profile_scope === "BUSINESS" ? "BUSINESS" : "PERSONAL",
        transactionDate: row.transaction_date || row.created_at || new Date().toISOString(),
    }
}

export async function POST(req: Request) {
    try {
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: "No autorizado" }, { status: 401 })
        }

        const body = await req.json().catch(() => ({}))
        const allowDemoFallback = Boolean(body?.allowDemoFallback)

        // Read profile settings (hands_free_mode, demo_mode_active, selected_banks)
        const { data: profileRow } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", user.id)
            .maybeSingle()

        const isDemoMode = Boolean(
            profileRow?.demo_mode_active ?? user.user_metadata?.demo_mode_active ?? false
        )

        const selectedBanks: string[] = Array.isArray(body?.selectedBanks)
            ? body.selectedBanks
            : Array.isArray(profileRow?.selected_banks)
              ? profileRow.selected_banks
              : Array.isArray(user.user_metadata?.selected_banks)
                ? user.user_metadata.selected_banks
                : ["bcp", "interbank", "bbva", "scotiabank", "yape", "plin"]

        const customBankEmails: string[] = Array.isArray(body?.customBankEmails)
            ? body.customBankEmails
            : Array.isArray(profileRow?.custom_bank_emails)
              ? profileRow.custom_bank_emails
              : Array.isArray(user.user_metadata?.custom_bank_emails)
                ? user.user_metadata.custom_bank_emails
                : []

        // Persist bank selection on profiles if column exists
        await supabase
            .from("profiles")
            .update({
                selected_banks: selectedBanks,
                custom_bank_emails: customBankEmails,
            })
            .eq("id", user.id)
            .then(() => null, () => null)

        // Load user memory rules from real table first
        let memoryRules: MemoryRuleRecord[] = []
        const { data: dbRules, error: rulesErr } = await supabase
            .from("memory_rules")
            .select("*")
            .eq("user_id", user.id)
            .eq("is_active", true)

        if (!rulesErr && Array.isArray(dbRules)) {
            memoryRules = dbRules.map((r: any) => ({
                id: r.id,
                naturalPhrase: r.natural_phrase || "",
                conditionField: r.condition_field,
                conditionOperator: r.condition_operator,
                conditionValue: r.condition_value,
                targetCategoryId: r.target_category_id,
                targetCategoryName: r.target_category_name || "Otros",
                targetProfile: r.target_profile || "UNDEFINED",
                autoApply: Boolean(r.auto_apply),
                isActive: Boolean(r.is_active),
            }))
        } else if (Array.isArray(user.user_metadata?.memory_rules)) {
            memoryRules = user.user_metadata.memory_rules
        }

        let extracted: ExtractedBankEmailTx[] = []
        let sourceMode: "GMAIL_LIVE" | "SIMULATED_DEMO" | "EMPTY" = "EMPTY"
        let gmailConnected = false

        // Try live Gmail API if user connected Google OAuth with gmail.readonly
        const oauthClient = await getGoogleOAuthClientForUser(user.id, supabase).catch(() => null)
        if (oauthClient) {
            gmailConnected = true
            try {
                const gmail = google.gmail({ version: "v1", auth: oauthClient })
                const activeSenders = PERU_BANK_EMAIL_CATALOG.filter(
                    (b) => selectedBanks.length === 0 || selectedBanks.includes(b.id)
                ).flatMap((b) => b.senders)

                const allSenders = Array.from(new Set([...activeSenders, ...customBankEmails]))
                const senderQuery =
                    allSenders.length > 0
                        ? `(${allSenders.map((s) => `from:${s}`).join(" OR ")})`
                        : "(BCP OR Interbank OR BBVA OR Scotiabank OR Yape OR Plin)"

                const listRes = await gmail.users.messages.list({
                    userId: "me",
                    q: `${senderQuery} newer_than:30d`,
                    maxResults: 30,
                })

                const messages = listRes.data.messages || []
                for (const msg of messages) {
                    if (!msg.id) continue
                    const detail = await gmail.users.messages.get({
                        userId: "me",
                        id: msg.id,
                        format: "full",
                    })
                    const headers = detail.data.payload?.headers || []
                    const from = headers.find((h) => h.name?.toLowerCase() === "from")?.value || ""
                    const subject =
                        headers.find((h) => h.name?.toLowerCase() === "subject")?.value || ""
                    const dateHdr =
                        headers.find((h) => h.name?.toLowerCase() === "date")?.value || ""
                    const dateIso = dateHdr
                        ? new Date(dateHdr).toISOString()
                        : new Date().toISOString()
                    const snippet = detail.data.snippet || ""
                    const bodyText =
                        extractPlainTextFromGmailPayload(detail.data.payload) || snippet

                    let parsed = parseBankEmailDeterministic({
                        messageId: msg.id,
                        from,
                        subject,
                        bodyText,
                        dateIso,
                    })

                    // Gemini AI fallback when regex parser doesn't recognize bank email format
                    if (!parsed && bodyText.length > 20) {
                        parsed = await parseBankEmailWithGemini({
                            messageId: msg.id,
                            from,
                            subject,
                            bodyText,
                            dateIso,
                        })
                    }

                    if (parsed) {
                        extracted.push(parsed)
                    }
                }
                if (extracted.length > 0) {
                    sourceMode = "GMAIL_LIVE"
                }
            } catch (gmailErr) {
                console.warn("[GMAIL_SCAN_ERROR]", gmailErr)
                gmailConnected = false
            }
        }

        // CRITICAL GUARD: Never inject fake sample transactions into real accounts!
        // Only allow sample transactions when Demo Mode is active or explicitly requested by Demo button.
        if (extracted.length === 0 && (isDemoMode || allowDemoFallback)) {
            extracted = generateRealisticDetectedBankEmails(selectedBanks)
            sourceMode = "SIMULATED_DEMO"
        }

        const processed = extracted.map((tx) => applyMemoryRulesToExtractedTx(tx, memoryRules))

        // Persist detected items in real table `pending_email_transactions` (deduplicated by external_email_id)
        if (processed.length > 0) {
            const rows = processed.map((tx) => ({
                user_id: user.id,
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
            }))

            const { error: upsertErr } = await supabase
                .from("pending_email_transactions")
                .upsert(rows, { onConflict: "user_id,external_email_id", ignoreDuplicates: true })

            // Fallback ONLY if SQL migration hasn't been applied yet
            if (upsertErr) {
                const existingPending: ExtractedBankEmailTx[] = Array.isArray(
                    user.user_metadata?.pending_email_tx
                )
                    ? user.user_metadata.pending_email_tx
                    : []
                const mergedMap = new Map<string, ExtractedBankEmailTx>()
                for (const item of [...existingPending, ...processed]) {
                    mergedMap.set(item.externalEmailId, item)
                }
                await supabase.auth
                    .updateUser({
                        data: {
                            ...(user.user_metadata || {}),
                            pending_email_tx: Array.from(mergedMap.values()).slice(0, 40),
                        },
                    })
                    .catch(() => null)
            }
        }

        const cardPaymentsCount = processed.filter(
            (t) => t.transactionType === "CARD_PAYMENT"
        ).length
        const uniqueCategories = new Set(processed.map((t) => t.suggestedCategoryName))
        const uniqueCards = new Set(processed.map((t) => t.sourceLabel))

        const dates = processed
            .map((t) => new Date(t.transactionDate).getTime())
            .filter((n) => Number.isFinite(n))
            .sort((a, b) => a - b)

        const minDate = dates.length > 0 ? new Date(dates[0]) : new Date()
        const maxDate = dates.length > 0 ? new Date(dates[dates.length - 1]) : new Date()
        const dateRangeLabel =
            processed.length > 0
                ? `${format(minDate, "d MMM", { locale: es })} - ${format(maxDate, "d MMM", { locale: es })}`
                : "Sin movimientos"

        return NextResponse.json({
            sourceMode,
            gmailConnected,
            isDemoMode,
            transactions: processed,
            summary: {
                totalDetected: processed.length,
                cardPayments: cardPaymentsCount,
                categoriesCount: uniqueCategories.size,
                cardsCount: uniqueCards.size,
                dateRange: dateRangeLabel,
            },
        })
    } catch (error: any) {
        if (
            error &&
            (error.digest === "DYNAMIC_SERVER_USAGE" ||
                String(error).includes("Dynamic server usage"))
        ) {
            throw error
        }
        console.error("[EMAIL_SYNC_SCAN_ERROR]", error)
        return NextResponse.json(
            { error: "No se pudieron escanear los correos bancarios" },
            { status: 500 }
        )
    }
}

export async function GET() {
    try {
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: "No autorizado" }, { status: 401 })
        }

        const [{ data: dbPending, error: pendingErr }, { data: profileRow }, { data: tokenRow }] =
            await Promise.all([
                supabase
                    .from("pending_email_transactions")
                    .select("*")
                    .eq("user_id", user.id)
                    .eq("status", "PENDING")
                    .order("transaction_date", { ascending: false })
                    .limit(50),
                supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
                supabase.from("google_tokens").select("id").eq("user_id", user.id).maybeSingle(),
            ])

        const pending: ExtractedBankEmailTx[] =
            !pendingErr && Array.isArray(dbPending)
                ? dbPending.map(mapDbPendingRow)
                : Array.isArray(user.user_metadata?.pending_email_tx)
                  ? user.user_metadata.pending_email_tx
                  : []

        return NextResponse.json({
            pending,
            gmailConnected: Boolean(tokenRow),
            handsFreeMode: Boolean(
                profileRow?.hands_free_mode ?? user.user_metadata?.hands_free_mode ?? false
            ),
            selectedBanks:
                profileRow?.selected_banks ||
                user.user_metadata?.selected_banks || [
                    "bcp",
                    "interbank",
                    "bbva",
                    "scotiabank",
                    "yape",
                    "plin",
                ],
        })
    } catch (error: any) {
        if (
            error &&
            (error.digest === "DYNAMIC_SERVER_USAGE" ||
                String(error).includes("Dynamic server usage"))
        ) {
            throw error
        }
        return NextResponse.json(
            { pending: [], handsFreeMode: false, gmailConnected: false },
            { status: 200 }
        )
    }
}
