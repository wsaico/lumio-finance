export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import {
    parseNaturalRuleToStructure,
    type MemoryRuleRecord,
} from "@/lib/server/bank-email-parser"

function mapDbRule(r: any): MemoryRuleRecord {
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

export async function GET() {
    try {
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()

        if (!user) {
            return NextResponse.json({ error: "No autorizado" }, { status: 401 })
        }

        const [{ data: dbRules, error: dbErr }, { data: profileRow }] = await Promise.all([
            supabase
                .from("memory_rules")
                .select("*")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false }),
            supabase.from("profiles").select("hands_free_mode").eq("id", user.id).maybeSingle(),
        ])

        const rules: MemoryRuleRecord[] =
            !dbErr && Array.isArray(dbRules)
                ? dbRules.map(mapDbRule)
                : Array.isArray(user.user_metadata?.memory_rules)
                  ? user.user_metadata.memory_rules
                  : []

        return NextResponse.json({
            rules,
            handsFreeMode: Boolean(
                profileRow?.hands_free_mode ?? user.user_metadata?.hands_free_mode ?? false
            ),
        })
    } catch (error: any) {
        if (
            error &&
            (error.digest === "DYNAMIC_SERVER_USAGE" ||
                String(error).includes("Dynamic server usage"))
        ) {
            throw error
        }
        return NextResponse.json({ rules: [], handsFreeMode: false })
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

        const body = await req.json()

        // Quick preview parse of natural language rule without saving
        if (body?.action === "parse_preview" && typeof body?.phrase === "string") {
            const parsed = parseNaturalRuleToStructure(body.phrase)
            return NextResponse.json({ parsed })
        }

        // Toggle Hands-Free mode ("Activar Modo Manos Libres")
        if (body?.action === "toggle_hands_free") {
            const enabled = Boolean(body?.enabled)
            const { error: profErr } = await supabase
                .from("profiles")
                .update({ hands_free_mode: enabled })
                .eq("id", user.id)

            if (profErr) {
                await supabase.auth
                    .updateUser({
                        data: { ...(user.user_metadata || {}), hands_free_mode: enabled },
                    })
                    .catch(() => null)
            }
            return NextResponse.json({ handsFreeMode: enabled })
        }

        // Toggle rule active state
        if (body?.action === "toggle_rule" && body?.id) {
            const { error: dbErr } = await supabase
                .from("memory_rules")
                .update({ is_active: Boolean(body.isActive), updated_at: new Date().toISOString() })
                .eq("id", body.id)
                .eq("user_id", user.id)

            if (dbErr) {
                const currentRules: MemoryRuleRecord[] = Array.isArray(
                    user.user_metadata?.memory_rules
                )
                    ? user.user_metadata.memory_rules
                    : []
                const updated = currentRules.map((r) =>
                    r.id === body.id ? { ...r, isActive: Boolean(body.isActive) } : r
                )
                await supabase.auth
                    .updateUser({
                        data: { ...(user.user_metadata || {}), memory_rules: updated },
                    })
                    .catch(() => null)
            }
            return NextResponse.json({ success: true })
        }

        // Delete rule
        if (body?.action === "delete_rule" && body?.id) {
            const { error: dbErr } = await supabase
                .from("memory_rules")
                .delete()
                .eq("id", body.id)
                .eq("user_id", user.id)

            if (dbErr) {
                const currentRules: MemoryRuleRecord[] = Array.isArray(
                    user.user_metadata?.memory_rules
                )
                    ? user.user_metadata.memory_rules
                    : []
                const updated = currentRules.filter((r) => r.id !== body.id)
                await supabase.auth
                    .updateUser({
                        data: { ...(user.user_metadata || {}), memory_rules: updated },
                    })
                    .catch(() => null)
            }
            return NextResponse.json({ success: true })
        }

        // Create new rule
        const baseStruct =
            typeof body?.naturalPhrase === "string" &&
            body.naturalPhrase.trim() &&
            !body?.conditionValue
                ? parseNaturalRuleToStructure(body.naturalPhrase)
                : null

        const conditionField = body?.conditionField || baseStruct?.conditionField || "VENDOR"
        const conditionValue = (body?.conditionValue || baseStruct?.conditionValue || "Uber").trim()
        const targetCategoryName =
            body?.targetCategoryName || baseStruct?.targetCategoryName || "Auto y movilidad"
        const targetProfile = body?.targetProfile || baseStruct?.targetProfile || "UNDEFINED"
        const autoApply = body?.autoApply !== undefined ? Boolean(body.autoApply) : true

        const fieldLabel =
            conditionField === "CARD_DIGITS"
                ? `Si pagas con la tarjeta ••${conditionValue}`
                : conditionField === "AMOUNT_GT"
                  ? `Si el monto es mayor a S/ ${conditionValue}`
                  : conditionField === "AMOUNT_LT"
                    ? `Si el monto es menor a S/ ${conditionValue}`
                    : conditionField === "KEYWORD"
                      ? `Si el texto dice "${conditionValue}"`
                      : `Cuando gastes en ${conditionValue}`

        const conditionOperator =
            conditionField === "AMOUNT_GT"
                ? "GT"
                : conditionField === "AMOUNT_LT"
                  ? "LT"
                  : conditionField === "CARD_DIGITS"
                    ? "EQUALS"
                    : "CONTAINS"

        const naturalPhrase =
            body?.naturalPhrase?.trim() || `${fieldLabel} → ${targetCategoryName}`

        const { data: inserted, error: insertErr } = await supabase
            .from("memory_rules")
            .insert({
                user_id: user.id,
                natural_phrase: naturalPhrase,
                condition_field: conditionField,
                condition_operator: conditionOperator,
                condition_value: conditionValue,
                target_category_id: body?.targetCategoryId || null,
                target_category_name: targetCategoryName,
                target_profile: targetProfile,
                auto_apply: autoApply,
                is_active: true,
            })
            .select("*")
            .single()

        if (!insertErr && inserted) {
            return NextResponse.json({ rule: mapDbRule(inserted) })
        }

        // Fallback if migration hasn't been applied yet
        const fallbackRule: MemoryRuleRecord = {
            id: `rule_${Date.now()}`,
            naturalPhrase,
            conditionField,
            conditionOperator,
            conditionValue,
            targetCategoryId: body?.targetCategoryId || null,
            targetCategoryName,
            targetProfile,
            autoApply,
            isActive: true,
        }
        const currentRules: MemoryRuleRecord[] = Array.isArray(user.user_metadata?.memory_rules)
            ? user.user_metadata.memory_rules
            : []
        await supabase.auth
            .updateUser({
                data: {
                    ...(user.user_metadata || {}),
                    memory_rules: [fallbackRule, ...currentRules].slice(0, 50),
                },
            })
            .catch(() => null)

        return NextResponse.json({ rule: fallbackRule })
    } catch (error: any) {
        if (
            error &&
            (error.digest === "DYNAMIC_SERVER_USAGE" ||
                String(error).includes("Dynamic server usage"))
        ) {
            throw error
        }
        console.error("[MEMORY_API_ERROR]", error)
        return NextResponse.json({ error: "No se pudo guardar la regla" }, { status: 500 })
    }
}
