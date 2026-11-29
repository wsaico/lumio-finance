export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { signGoogleOAuthState } from "@/lib/google-oauth-state"
import { buildOutlookAuthUrl, isOutlookConfigured, resolveOutlookRedirectUri } from "@/lib/server/outlook-mail"

const NOT_CONFIGURED = {
    error: "Outlook no está configurado en el servidor (faltan MICROSOFT_CLIENT_ID y MICROSOFT_CLIENT_SECRET).",
    code: "OUTLOOK_NOT_CONFIGURED",
}

/** Web: redirige a Microsoft para conectar Outlook / Hotmail */
export async function GET(request: Request) {
    if (!isOutlookConfigured()) return NextResponse.json(NOT_CONFIGURED, { status: 503 })
    const supabase = await createClient()
    const {
        data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.redirect(new URL("/login", request.url))

    // El state firmado ata la autorización a este usuario y caduca en 15 minutos
    const state = signGoogleOAuthState({ userId: user.id })
    return NextResponse.redirect(buildOutlookAuthUrl(resolveOutlookRedirectUri(request.url), state))
}

/** Web (ventana emergente) y app (con `redirectUri` de vuelta): devuelve el enlace de autorización */
export async function POST(request: Request) {
    if (!isOutlookConfigured()) return NextResponse.json(NOT_CONFIGURED, { status: 503 })
    const supabase = await createClient()
    const {
        data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const redirectUri = typeof body?.redirectUri === "string" ? body.redirectUri : undefined
    const state = signGoogleOAuthState({ userId: user.id, redirectUri })
    return NextResponse.json({ authUrl: buildOutlookAuthUrl(resolveOutlookRedirectUri(request.url), state) })
}

/** Desconecta Outlook: se borra el permiso guardado */
export async function DELETE() {
    const supabase = await createClient()
    const {
        data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    const { error } = await supabase.from("microsoft_tokens").delete().eq("user_id", user.id)
    if (error) return NextResponse.json({ error: "No se pudo desconectar Outlook" }, { status: 500 })
    return NextResponse.json({ ok: true })
}
