export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import * as z from "zod"
import { createClient } from "@/lib/supabase/server"

const nameSchema = z.object({ name: z.string().trim().min(2).max(80) })
const migrateSchema = z.object({ categoryIds: z.array(z.string().uuid()).min(1).max(5) })

async function session() {
    const supabase = await createClient()
    const {
        data: { user },
    } = await supabase.auth.getUser()
    return { supabase, user }
}

const fail = (error: unknown) => {
    if ((error as any)?.digest === "DYNAMIC_SERVER_USAGE" || String(error).includes("Dynamic server usage")) throw error
    console.error("[BUSINESS]", error)
    return NextResponse.json({ error: "No se pudo completar la operación" }, { status: 500 })
}

export async function GET() {
    try {
        const { supabase, user } = await session()
        if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
        const { data, error } = await supabase.from("business_profiles").select("name").eq("user_id", user.id).maybeSingle()
        if (error) throw error
        return NextResponse.json({ business: data })
    } catch (error) {
        return fail(error)
    }
}

/** Crea la empresa o le cambia el nombre. */
export async function PUT(req: Request) {
    try {
        const { supabase, user } = await session()
        if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
        const parsed = nameSchema.safeParse(await req.json().catch(() => null))
        if (!parsed.success) {
            return NextResponse.json({ error: "El nombre debe tener entre 2 y 80 letras" }, { status: 400 })
        }
        const { error } = await supabase.from("business_profiles").upsert({ user_id: user.id, name: parsed.data.name })
        if (error) throw error
        return NextResponse.json({ business: { name: parsed.data.name } })
    } catch (error) {
        return fail(error)
    }
}

/** Pasa a la empresa todos los movimientos de hasta 5 categorías. No cambia saldos. */
export async function POST(req: Request) {
    try {
        const { supabase, user } = await session()
        if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
        const parsed = migrateSchema.safeParse(await req.json().catch(() => null))
        if (!parsed.success) return NextResponse.json({ error: "Elige de 1 a 5 categorías" }, { status: 400 })

        const { data: business } = await supabase.from("business_profiles").select("name").eq("user_id", user.id).maybeSingle()
        if (!business) return NextResponse.json({ error: "Crea tu empresa primero" }, { status: 409 })

        const ids = parsed.data.categoryIds.join(",")
        const { data, error } = await supabase
            .from("transactions")
            .update({ profile_scope: "BUSINESS" })
            .eq("user_id", user.id)
            .or(`expense_category_id.in.(${ids}),income_category_id.in.(${ids})`)
            .select("id")
        if (error) throw error
        return NextResponse.json({ moved: data?.length || 0 })
    } catch (error) {
        return fail(error)
    }
}
