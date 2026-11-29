export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { getServiceRoleClient } from "@/lib/server/system-settings"
import { verifyGoogleOAuthState } from "@/lib/google-oauth-state"
import {
    OUTLOOK_SCOPES,
    exchangeOutlookCode,
    outlookAccountEmail,
    resolveOutlookRedirectUri,
} from "@/lib/server/outlook-mail"

const withQuery = (base: string, query: string) => `${base}${base.includes("?") ? "&" : "?"}${query}`

/** Página que cierra la ventana emergente y avisa a la web (o vuelve a la app) */
function finishWeb(ok: boolean, message?: string) {
    const payload = JSON.stringify(ok ? "OUTLOOK_AUTH_SUCCESS" : "OUTLOOK_AUTH_ERROR")
    const text = ok ? "Outlook conectado. Cerrando..." : `No se pudo conectar Outlook. ${message || ""}`
    const html = `<!DOCTYPE html><html><body><script>
      if (window.opener) { window.opener.postMessage(${payload}, window.location.origin); window.close(); }
      else { window.location.href = '/dashboard/pending'; }
    </script><p>${text.replace(/[<>&"]/g, "")}</p></body></html>`
    return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } })
}

export async function GET(req: Request) {
    const { searchParams } = new URL(req.url)
    const state = verifyGoogleOAuthState(searchParams.get("state"))
    if (!state) {
        return NextResponse.json({ error: "La autorización con Microsoft expiró o es inválida." }, { status: 400 })
    }
    const mobile = state.redirectUri

    try {
        const oauthError = searchParams.get("error")
        if (oauthError) {
            if (mobile) return NextResponse.redirect(withQuery(mobile, `status=cancelled&error=${encodeURIComponent(oauthError)}`))
            return finishWeb(false, searchParams.get("error_description") || oauthError)
        }
        const code = searchParams.get("code")
        if (!code) return NextResponse.json({ error: "Falta el código de Microsoft" }, { status: 400 })

        let db: any
        if (mobile) {
            // Desde la app no hay sesión web: el state firmado identifica al usuario
            db = getServiceRoleClient()
            if (!db) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY para guardar la conexión")
        } else {
            const supabase = await createClient()
            const {
                data: { user },
            } = await supabase.auth.getUser()
            // El state debe pertenecer a la misma sesión que completa el flujo
            if (!user || user.id !== state.userId) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
            db = supabase
        }

        const tokens = await exchangeOutlookCode(code, resolveOutlookRedirectUri(req.url))
        const email = await outlookAccountEmail(tokens.access_token)
        const { error } = await db.from("microsoft_tokens").upsert(
            {
                user_id: state.userId,
                access_token: tokens.access_token,
                ...(tokens.refresh_token ? { refresh_token: tokens.refresh_token } : {}),
                expiry_date: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
                email,
                scope: tokens.scope || OUTLOOK_SCOPES.join(" "),
                updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" }
        )
        if (error) throw new Error(`No se pudo guardar la conexión: ${error.message}`)

        if (mobile) return NextResponse.redirect(withQuery(mobile, "status=connected"))
        return finishWeb(true)
    } catch (error: any) {
        if (error?.digest === "DYNAMIC_SERVER_USAGE" || String(error).includes("Dynamic server usage")) throw error
        console.error("[OUTLOOK_OAUTH_CALLBACK_ERROR]", error)
        if (mobile) return NextResponse.redirect(withQuery(mobile, `status=error&error=${encodeURIComponent(error?.message || "oauth_error")}`))
        return finishWeb(false, error?.message)
    }
}
