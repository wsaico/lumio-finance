export const dynamic = "force-dynamic"

import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { interpret } from "@/lib/ai/assistant"
import { loadAssistantContext, resolveDictatedAccount } from "@/lib/server/assistant-context"
import { isRateLimited, parseAudio } from "@/lib/server/ai-guard"

/** Dictado o texto -> borrador de movimiento. No guarda nada. */
export async function POST(req: Request) {
    try {
        const supabase = await createClient()
        const {
            data: { user },
        } = await supabase.auth.getUser()
        if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 })
        if (isRateLimited(user.id)) {
            return NextResponse.json({ error: "Demasiadas solicitudes. Espera un minuto." }, { status: 429 })
        }

        const body = await req.json().catch(() => ({}))
        const text = String(body?.text || "").trim().slice(0, 500)
        const audio = body?.audio ? parseAudio(body.audio) : null
        if (!audio && !text) {
            return NextResponse.json(
                { error: "Envía un texto o un audio corto (formato no admitido o demasiado largo)" },
                { status: 400 }
            )
        }

        const context = await loadAssistantContext(supabase, user.id)
        const result = await interpret({
            text: audio ? undefined : text,
            audio: audio || undefined,
            today: context.today,
            categories: context.categories,
            accounts: context.accounts.map((a) => a.name),
            currency: context.currency,
        })
        const expense = result.intent === "register" ? result.expense : null
        const account = expense ? resolveDictatedAccount(context.accounts, expense.accountName) : null

        return NextResponse.json({
            transcript: result.transcript,
            draft: expense ? { ...expense, accountId: account?.accountId || null } : null,
            message: result.intent === "register" ? null : result.reply,
        })
    } catch (error: any) {
        if (error?.digest === "DYNAMIC_SERVER_USAGE" || String(error).includes("Dynamic server usage")) {
            throw error
        }
        console.error("[AI_EXTRACT]", error)
        return NextResponse.json({ error: "No se pudo entender el audio. Inténtalo de nuevo." }, { status: 502 })
    }
}
