import { headers } from "next/headers"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

/** Diagnóstico temporal: dice qué encabezados llegan al servidor (sin mostrar el token). */
export async function GET() {
    const h = await headers()
    const auth = h.get("authorization")
    return NextResponse.json(
        {
            hasAuthorization: Boolean(auth),
            authScheme: auth ? auth.split(" ")[0] : null,
            authLength: auth ? auth.length : 0,
            kolqiAuthLength: h.get("x-kolqi-authorization")?.length ?? 0,
            headerNames: [...h.keys()].sort(),
            host: h.get("host"),
            userAgent: h.get("user-agent"),
            commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
        },
        { headers: { "Cache-Control": "no-store" } }
    )
}
