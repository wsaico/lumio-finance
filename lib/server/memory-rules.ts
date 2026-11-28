import type { SupabaseClient } from "@supabase/supabase-js"
import type { MemoryRuleRecord } from "@/lib/server/bank-email-parser"

/** La tabla `memory_rules` es la única fuente de las reglas. */
export function mapDbRule(r: any): MemoryRuleRecord {
    return {
        id: r.id,
        naturalPhrase: r.natural_phrase || "",
        conditionField: r.condition_field || "VENDOR",
        conditionOperator: r.condition_operator || "CONTAINS",
        conditionValue: r.condition_value || "",
        targetCategoryId: r.target_category_id || null,
        targetCategoryName: r.target_category_name || "Otros",
        targetProfile: r.target_profile || "UNDEFINED",
        autoApply: Boolean(r.auto_apply),
        isActive: Boolean(r.is_active),
    }
}

export async function loadActiveRules(supabase: SupabaseClient, userId: string) {
    const { data, error } = await supabase
        .from("memory_rules")
        .select("*")
        .eq("user_id", userId)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
    if (error) throw error
    return (data || []).map(mapDbRule)
}
