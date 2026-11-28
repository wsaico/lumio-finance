"use client"

import { useRef, useState } from "react"
import { Camera, Loader2, Mic, Square } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { imageToDataUrl } from "@/lib/capture/media"
import { useVoiceRecorder, type RecordedAudio } from "@/hooks/useVoiceRecorder"

export interface CaptureDraft {
    type: "EXPENSE" | "INCOME"
    amount: number
    currency: string
    description: string
    categoryName?: string | null
    date?: string | null
    notes?: string
}

/** Botones "Dictar" y "Escanear". Entregan un borrador; no guardan nada. */
export function SmartCapture({
    onDraft,
    className,
}: {
    onDraft: (draft: CaptureDraft) => void
    className?: string
}) {
    const [busy, setBusy] = useState(false)
    const fileRef = useRef<HTMLInputElement>(null)

    const send = async (url: string, body: unknown) => {
        const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || "No se pudo procesar")
        return data
    }

    const run = async (task: () => Promise<void>) => {
        setBusy(true)
        try {
            await task()
        } catch (error: any) {
            toast.error(error?.message || "No se pudo procesar")
        } finally {
            setBusy(false)
        }
    }

    const handleAudio = (audio: RecordedAudio) =>
        run(async () => {
            const data = await send("/api/ai/extract", { audio })
            if (!data.draft) {
                toast.info(data.message || "No entendí el monto. Dilo otra vez.", {
                    description: data.transcript || undefined,
                })
                return
            }
            onDraft(data.draft)
            toast.success("Revisa los datos antes de guardar", { description: data.transcript })
        })

    const handleFile = (file: File) =>
        run(async () => {
            const scanned = await send("/api/ai/scan-receipt", { image: await imageToDataUrl(file) })
            if (!scanned.amount) throw new Error("No encontré el monto en la imagen")
            onDraft({
                type: scanned.transactionType === "INCOME" ? "INCOME" : "EXPENSE",
                amount: scanned.amount,
                currency: scanned.currency || "PEN",
                description: scanned.description || scanned.vendor || "Comprobante",
                date: scanned.date,
                notes: [scanned.receiptType, scanned.operationNumber && `Nro. op: ${scanned.operationNumber}`]
                    .filter(Boolean)
                    .join(" · "),
            })
            if (scanned.possibleDuplicate) {
                toast.warning("Posible duplicado", { description: scanned.possibleDuplicate.reason })
            } else {
                toast.success("Revisa los datos antes de guardar")
            }
        })

    const { recording, toggle } = useVoiceRecorder(handleAudio)
    const button =
        "h-10 px-4 rounded-full text-xs font-extrabold inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"

    return (
        <div className={cn("flex items-center gap-2", className)}>
            <button
                type="button"
                disabled={busy}
                onClick={toggle}
                className={cn(button, recording ? "bg-rose-500 text-white animate-pulse" : "bg-primary/10 text-primary hover:bg-primary/18")}
            >
                {recording ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-4 w-4" />}
                {recording ? "Detener" : "Dictar"}
            </button>
            <button
                type="button"
                disabled={busy || recording}
                onClick={() => fileRef.current?.click()}
                className={cn(button, "bg-primary/10 text-primary hover:bg-primary/18")}
            >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                {busy ? "Leyendo..." : "Escanear"}
            </button>
            <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ""
                    if (file) handleFile(file)
                }}
            />
        </div>
    )
}
