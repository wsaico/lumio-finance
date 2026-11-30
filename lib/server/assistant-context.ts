import type { SupabaseClient } from "@supabase/supabase-js"
import { matchAccountByName } from "@/lib/ingest/rules"
import { zonedWallTimeToUtcIso } from "@/lib/timezone"

export interface AssistantAccount {
    id: string
    name: string
    bank_name: string | null
    account_type: string | null
    currency_code: string | null
}

export async function loadAssistantContext(supabase: SupabaseClient, userId: string) {
    const [{ data: profile }, { data: expense }, { data: income }, { data: accounts }] = await Promise.all([
        supabase.from("profiles").select("timezone, base_currency").eq("id", userId).maybeSingle(),
        supabase.from("expense_categories").select("name").or(`user_id.is.null,user_id.eq.${userId}`),
        supabase.from("income_categories").select("name").or(`user_id.is.null,user_id.eq.${userId}`),
        supabase
            .from("accounts")
            .select("id, name, bank_name, account_type, currency_code")
            .eq("user_id", userId)
            .eq("is_active", true)
            .or("archived.is.null,archived.eq.false"),
    ])
    const timezone: string = profile?.timezone || "America/Lima"
    // en-CA formatea como YYYY-MM-DD
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date())
    const categories = Array.from(
        new Set([...(expense || []), ...(income || [])].map((c) => String(c.name)))
    )
    return {
        timezone,
        today,
        categories,
        accounts: (accounts || []) as AssistantAccount[],
        currency: (profile?.base_currency as string) || "PEN",
    }
}

/** La cuenta dictada, entre las del usuario. */
export function resolveDictatedAccount(accounts: AssistantAccount[], said?: string | null) {
    const found = matchAccountByName(accounts, said)
    return found ? { accountId: found.id, accountName: found.name, accountCurrency: found.currency_code || null } : null
}

/**
 * Fecha y hora dichas -> instante real en la zona del usuario.
 * Sin hora: hoy = ahora; otro día = mediodía de ese día.
 */
export function dictatedInstant(day: string | null | undefined, time: string | null | undefined, today: string, timezone: string) {
    const date = day || today
    if (!time) {
        if (date === today) return new Date().toISOString()
        time = "12:00"
    }
    const [y, m, d] = date.split("-").map(Number)
    const [hh, mm] = time.split(":").map(Number)
    return zonedWallTimeToUtcIso(y, m, d, hh, mm, 0, 0, timezone)
}
