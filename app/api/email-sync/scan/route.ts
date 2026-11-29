export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { getGoogleOAuthClientForUser } from "@/lib/google-drive"
import {
    applyMemoryRulesToExtractedTx,
    generateRealisticDetectedBankEmails,
    type ExtractedBankEmailTx,
} from "@/lib/server/bank-email-parser"
import { fetchBankEmails, GMAIL_SCOPE } from "@/lib/server/gmail-bank"
import { fetchOutlookBankEmails, getOutlookAccessToken, isOutlookConfigured } from "@/lib/server/outlook-mail"
import { loadActiveRules } from "@/lib/server/memory-rules"
import { listPending, savePending } from "@/lib/server/email-pending"
import { format } from "date-fns"
import { es } from "date-fns/locale"

const DEFAULT_BANKS = ["bcp", "interbank", "bbva", "scotiabank", "yape", "plin"]

async function hasGmailAccess(supabase: any, userId: string) {
    const { data } = await supabase
        .from("google_tokens")
        .select("scope")
        .eq("user_id", userId)
        .maybeSingle()
    return Boolean(data?.scope?.includes(GMAIL_SCOPE))
}

async function outlookStatus(supabase: any, userId: string) {
    const { data } = await supabase.from("microsoft_tokens").select("email").eq("user_id", userId).maybeSingle()
    return { connected: Boolean(data), email: (data?.email as string | null) || null }
}

function isDynamicUsage(error: any) {
    return error?.digest === "DYNAMIC_SERVER_USAGE" || String(error).includes("Dynamic server usage")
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
        const { data: profile } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", user.id)
            .maybeSingle()

        const isDemoMode = Boolean(
            profile?.demo_mode_active ?? user.user_metadata?.demo_mode_active ?? false
        )
        const selectedBanks: string[] = Array.isArray(body?.selectedBanks)
            ? body.selectedBanks
            : profile?.selected_banks || DEFAULT_BANKS
        const customBankEmails: string[] = Array.isArray(body?.customBankEmails)
            ? body.customBankEmails
            : profile?.custom_bank_emails || []

        if (Array.isArray(body?.selectedBanks) || Array.isArray(body?.customBankEmails)) {
            await supabase
                .from("profiles")
                .update({ selected_banks: selectedBanks, custom_bank_emails: customBankEmails })
                .eq("id", user.id)
        }

        let extracted: ExtractedBankEmailTx[] = []
        let sourceMode: "GMAIL_LIVE" | "SIMULATED_DEMO" | "EMPTY" = "EMPTY"
        let gmailConnected = await hasGmailAccess(supabase, user.id)
        let outlook = await outlookStatus(supabase, user.id)
        const errors: string[] = []

        if (gmailConnected) {
            try {
                const auth = await getGoogleOAuthClientForUser(user.id, supabase)
                if (!auth) throw new Error("Sin credenciales de Google")
                extracted = await fetchBankEmails(auth, {
                    selectedBanks,
                    customSenders: customBankEmails,
                    newerThan: "30d",
                    maxResults: 30,
                })
            } catch (gmailErr) {
                console.warn("[GMAIL_SCAN_ERROR]", gmailErr)
                gmailConnected = false
                errors.push("No pudimos leer tu Gmail. Vuelve a conectarlo.")
            }
        }

        // Outlook / Hotmail: mismo lector, mismos pendientes
        if (outlook.connected) {
            try {
                const token = await getOutlookAccessToken(user.id, supabase)
                if (!token) throw new Error("Permiso de Outlook vencido")
                extracted = extracted.concat(
                    await fetchOutlookBankEmails(token, {
                        selectedBanks,
                        customSenders: customBankEmails,
                        days: 30,
                        maxResults: 30,
                    })
                )
            } catch (outlookErr) {
                console.warn("[OUTLOOK_SCAN_ERROR]", outlookErr)
                outlook = { ...outlook, connected: false }
                errors.push("No pudimos leer tu Outlook. Vuelve a conectarlo.")
            }
        }
        if (extracted.length > 0) sourceMode = "GMAIL_LIVE"

        // Datos de ejemplo solo en modo demostración, nunca en cuentas reales
        if (extracted.length === 0 && isDemoMode) {
            extracted = generateRealisticDetectedBankEmails(selectedBanks)
            sourceMode = "SIMULATED_DEMO"
        }

        const rules = await loadActiveRules(supabase, user.id)
        await savePending(
            supabase,
            user.id,
            extracted.map((tx) => applyMemoryRulesToExtractedTx(tx, rules))
        )
        // Solo lo que sigue pendiente: no se vuelve a ofrecer lo aprobado o rechazado
        const pending = await listPending(supabase, user.id)

        const dates = pending
            .map((t) => new Date(t.transactionDate).getTime())
            .filter((n) => Number.isFinite(n))
            .sort((a, b) => a - b)
        const label = (n: number) => format(new Date(n), "d MMM", { locale: es })

        return NextResponse.json({
            sourceMode,
            gmailConnected,
            outlookConnected: outlook.connected,
            outlookEmail: outlook.email,
            outlookConfigured: isOutlookConfigured(),
            errors,
            isDemoMode,
            transactions: pending,
            summary: {
                totalDetected: pending.length,
                cardPayments: pending.filter((t) => t.transactionType === "CARD_PAYMENT").length,
                categoriesCount: new Set(pending.map((t) => t.suggestedCategoryName)).size,
                cardsCount: new Set(pending.map((t) => t.sourceLabel)).size,
                dateRange: dates.length
                    ? `${label(dates[0])} - ${label(dates[dates.length - 1])}`
                    : "Sin movimientos",
            },
        })
    } catch (error: any) {
        if (isDynamicUsage(error)) throw error
        console.error("[EMAIL_SYNC_SCAN_ERROR]", error)
        return NextResponse.json({ error: "No se pudieron escanear los correos bancarios" }, { status: 500 })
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

        const [pending, { data: profile }, gmailConnected, outlook] = await Promise.all([
            listPending(supabase, user.id),
            supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
            hasGmailAccess(supabase, user.id),
            outlookStatus(supabase, user.id),
        ])

        return NextResponse.json({
            pending,
            gmailConnected,
            outlookConnected: outlook.connected,
            outlookEmail: outlook.email,
            outlookConfigured: isOutlookConfigured(),
            handsFreeMode: Boolean(profile?.hands_free_mode),
            selectedBanks: profile?.selected_banks || DEFAULT_BANKS,
        })
    } catch (error: any) {
        if (isDynamicUsage(error)) throw error
        console.error("[EMAIL_SYNC_LIST_ERROR]", error)
        return NextResponse.json({ error: "No se pudieron cargar los pendientes" }, { status: 500 })
    }
}
