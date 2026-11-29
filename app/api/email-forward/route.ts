export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { getServiceRoleClient } from "@/lib/server/system-settings"
import { aliasAddress, newAlias } from "@/lib/server/inbound-mail"
import { resolveSenders } from "@/lib/server/bank-mail"

const DEFAULT_BANKS = ["bcp", "interbank", "bbva", "scotiabank", "yape", "plin"]

async function currentUser() {
    const supabase = await createClient()
    const {
        data: { user },
    } = await supabase.auth.getUser()
    return { supabase, user }
}

/** Crea la dirección si no existe; la escribe el servidor, el usuario solo la lee */
async function ensureAlias(userId: string, rotate = false) {
    const db = getServiceRoleClient()
    if (!db) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY")
    const { data: existing } = await db.from("email_forward_aliases").select("*").eq("user_id", userId).maybeSingle()
    if (existing && !rotate) return existing
    for (let attempt = 0; attempt < 3; attempt++) {
        const row = {
            user_id: userId,
            alias: newAlias(),
            gmail_confirmation_code: null,
            gmail_confirmation_url: null,
            gmail_confirmation_at: null,
        }
        const { data, error } = await db.from("email_forward_aliases").upsert(row, { onConflict: "user_id" }).select().single()
        if (!error) return data
    }
    throw new Error("No se pudo crear la dirección de reenvío")
}

/** La dirección de reenvío del usuario, el código de Gmail si llegó, y los remitentes para el filtro */
export async function GET() {
    const { supabase, user } = await currentUser()
    if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    try {
        const row = await ensureAlias(user.id)
        const { data: profile } = await supabase
            .from("profiles")
            .select("selected_banks, custom_bank_emails")
            .eq("id", user.id)
            .maybeSingle()
        const senders = resolveSenders(profile?.selected_banks || DEFAULT_BANKS, profile?.custom_bank_emails || [])
        return NextResponse.json({
            address: aliasAddress(row.alias),
            gmailConfirmationCode: row.gmail_confirmation_code,
            gmailConfirmationUrl: row.gmail_confirmation_url,
            gmailConfirmationAt: row.gmail_confirmation_at,
            lastReceivedAt: row.last_received_at,
            receivedCount: row.received_count || 0,
            // Para el filtro de Gmail: from:(a OR b OR c)
            gmailFilter: `from:(${senders.join(" OR ")})`,
            senders,
        })
    } catch (error: any) {
        return NextResponse.json({ error: error?.message || "No se pudo obtener la dirección" }, { status: 500 })
    }
}

/** Cambia la dirección (si se filtró): la anterior deja de recibir */
export async function POST(req: Request) {
    const { user } = await currentUser()
    if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    const body = await req.json().catch(() => ({}))
    if (body?.action !== "rotate") return NextResponse.json({ error: "Acción no válida" }, { status: 400 })
    try {
        const row = await ensureAlias(user.id, true)
        return NextResponse.json({ address: aliasAddress(row.alias) })
    } catch (error: any) {
        return NextResponse.json({ error: error?.message || "No se pudo cambiar la dirección" }, { status: 500 })
    }
}
