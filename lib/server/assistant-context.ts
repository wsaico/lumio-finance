import type { SupabaseClient } from "@supabase/supabase-js"

export async function loadAssistantContext(supabase: SupabaseClient, userId: string) {
    const [{ data: profile }, { data: expense }, { data: income }] = await Promise.all([
        supabase.from("profiles").select("timezone, base_currency").eq("id", userId).maybeSingle(),
        supabase.from("expense_categories").select("name").or(`user_id.is.null,user_id.eq.${userId}`),
        supabase.from("income_categories").select("name").or(`user_id.is.null,user_id.eq.${userId}`),
    ])
    const timezone: string = profile?.timezone || "America/Lima"
    // en-CA formatea como YYYY-MM-DD
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date())
    const categories = Array.from(
        new Set([...(expense || []), ...(income || [])].map((c) => String(c.name)))
    )
    return { timezone, today, categories, currency: (profile?.base_currency as string) || "PEN" }
}
