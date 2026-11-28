export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { parseNaturalRuleToStructure } from "@/lib/server/bank-email-parser"
import { mapDbRule } from "@/lib/server/memory-rules"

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

        if (dbErr) throw dbErr

        return NextResponse.json({
            rules: (dbRules || []).map(mapDbRule),
            handsFreeMode: Boolean(profileRow?.hands_free_mode),
        })
    } catch (error: any) {
        if (
            error &&
            (error.digest === "DYNAMIC_SERVER_USAGE" ||
                String(error).includes("Dynamic server usage"))
        ) {
            throw error
        }
        console.error("[MEMORY_API_ERROR]", error)
        return NextResponse.json({ error: "No se pudieron cargar las reglas" }, { status: 500 })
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

            if (profErr) throw profErr
            return NextResponse.json({ handsFreeMode: enabled })
        }

        // Toggle rule active state
        if (body?.action === "toggle_rule" && body?.id) {
            const { error: dbErr } = await supabase
                .from("memory_rules")
                .update({ is_active: Boolean(body.isActive), updated_at: new Date().toISOString() })
                .eq("id", body.id)
                .eq("user_id", user.id)

            if (dbErr) throw dbErr
            return NextResponse.json({ success: true })
        }

        // Delete rule
        if (body?.action === "delete_rule" && body?.id) {
            const { error: dbErr } = await supabase
                .from("memory_rules")
                .delete()
                .eq("id", body.id)
                .eq("user_id", user.id)

            if (dbErr) throw dbErr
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
        const conditionValue = String(body?.conditionValue || baseStruct?.conditionValue || "").trim()
        const targetCategoryName = String(
            body?.targetCategoryName || baseStruct?.targetCategoryName || ""
        ).trim()
        if (!conditionValue || !targetCategoryName) {
            return NextResponse.json(
                { error: "Indica la condición y la categoría de la regla" },
                { status: 400 }
            )
        }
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

        if (insertErr) throw insertErr
        return NextResponse.json({ rule: mapDbRule(inserted) })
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
