"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Camera, Loader2, MessageCircle, Mic, Square } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { PENDING_SCAN_KEY, RECEIPT_ACCEPT, receiptToDataUrl } from "@/lib/capture/media"
import { useSettingsStore } from "@/hooks/useSettingsStore"
import { useVoiceRecorder, type RecordedAudio } from "@/hooks/useVoiceRecorder"

export interface CaptureDraft {
    type: "EXPENSE" | "INCOME"
    amount: number
    currency: string
    description: string
    categoryName?: string | null
    date?: string | null
    notes?: string
    /** Datos del comprobante leído */
    document?: { documentKind?: string; documentNumber?: string; supplier?: string }
}

/**
 * Formas de captura en orden de prioridad: dictar, chat y escanear.
 * Solo entregan un borrador; guardar siempre lo decide el usuario.
 */
export function SmartCapture({
    onDraft,
    autoStartVoice = false,
}: {
    /** `source` explica de dónde salió el borrador */
    onDraft: (draft: CaptureDraft, source: string) => void
    autoStartVoice?: boolean
}) {
    const [busy, setBusy] = useState<"voice" | "scan" | null>(null)
    const scanEnabled = useSettingsStore((s) => s.enableAIReceiptScanning)
    const fileRef = useRef<HTMLInputElement>(null)
    const autoStarted = useRef(false)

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

    const run = async (kind: "voice" | "scan", task: () => Promise<void>) => {
        setBusy(kind)
        try {
            await task()
        } catch (error: any) {
            toast.error(error?.message || "No se pudo procesar")
        } finally {
            setBusy(null)
        }
    }

    const handleAudio = (audio: RecordedAudio) =>
        run("voice", async () => {
            const data = await send("/api/ai/extract", { audio })
            if (!data.draft) {
                toast.info(data.message || "No entendí el monto. Dilo otra vez.", {
                    description: data.transcript || undefined,
                })
                return
            }
            onDraft(data.draft, data.transcript ? `Escuché: “${data.transcript}”` : "Dictado")
        })

    const handleImage = (image: () => Promise<string>) =>
        run("scan", async () => {
            const scanned = await send("/api/ai/scan-receipt", { image: await image() })
            if (!scanned.amount) throw new Error("No encontré el monto en el comprobante")
            if (scanned.possibleDuplicate) {
                toast.warning("Posible duplicado", { description: scanned.possibleDuplicate.reason })
            }
            onDraft(
                {
                    type: scanned.transactionType === "INCOME" ? "INCOME" : "EXPENSE",
                    amount: scanned.amount,
                    currency: scanned.currency || "PEN",
                    description: scanned.description || scanned.vendor || "Comprobante",
                    date: scanned.date,
                    document: {
                        documentKind: scanned.receiptType || scanned.walletApp,
                        documentNumber: scanned.receiptNumber || scanned.operationNumber || undefined,
                        supplier: scanned.vendor || undefined,
                    },
                },
                "Leído de tu comprobante"
            )
        })

    const { recording, toggle } = useVoiceRecorder(handleAudio)

    useEffect(() => {
        if (autoStartVoice && !autoStarted.current) {
            autoStarted.current = true
            toggle()
        }
    }, [autoStartVoice, toggle])

    useEffect(() => {
        const stored = sessionStorage.getItem(PENDING_SCAN_KEY)
        if (!stored) return
        sessionStorage.removeItem(PENDING_SCAN_KEY)
        handleImage(async () => stored)
        // Solo al abrir la pantalla
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const secondary =
        "flex items-center justify-center gap-2 h-12 rounded-full border border-border/70 bg-card hover:border-primary/40 hover:bg-primary/5 text-sm font-extrabold text-foreground transition-colors cursor-pointer disabled:opacity-50"

    return (
        <section aria-label="Registro rápido" className="rounded-[2rem] bg-card border border-border/70 shadow-sm p-5">
            <div className="flex flex-col items-center text-center gap-2">
                <button
                    type="button"
                    onClick={toggle}
                    disabled={busy !== null}
                    aria-label={recording ? "Detener dictado" : "Dictar movimiento"}
                    className={cn(
                        "h-20 w-20 rounded-full flex items-center justify-center shadow-xl transition-transform active:scale-95 cursor-pointer disabled:opacity-60",
                        recording
                            ? "bg-rose-500 text-white shadow-rose-500/35 animate-pulse"
                            : "bg-primary text-primary-foreground shadow-primary/30 hover:scale-105"
                    )}
                >
                    {busy === "voice" ? (
                        <Loader2 className="h-8 w-8 animate-spin" />
                    ) : recording ? (
                        <Square className="h-7 w-7 fill-current" />
                    ) : (
                        <Mic className="h-8 w-8" />
                    )}
                </button>
                <p className="text-base font-black text-foreground" aria-live="polite">
                    {busy === "voice" ? "Entendiendo..." : recording ? "Te escucho, toca para terminar" : "Dictar"}
                </p>
                <p className="text-xs text-muted-foreground">“Gasté 25 soles en la farmacia”</p>
            </div>

            <div className={cn("grid gap-2.5 mt-4", scanEnabled ? "grid-cols-2" : "grid-cols-1")}>
                <Link href="/dashboard/lumio-ai" className={secondary}>
                    <MessageCircle className="h-4 w-4 text-primary" />
                    Chat
                </Link>
                {/* Ajustes › Transacciones › Escáner de comprobantes con IA */}
                {scanEnabled && <button
                    type="button"
                    disabled={busy !== null || recording}
                    onClick={() => fileRef.current?.click()}
                    className={secondary}
                >
                    {busy === "scan" ? (
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    ) : (
                        <Camera className="h-4 w-4 text-primary" />
                    )}
                    {busy === "scan" ? "Leyendo..." : "Foto o PDF"}
                </button>}
            </div>
            <input
                ref={fileRef}
                type="file"
                accept={RECEIPT_ACCEPT}
                className="hidden"
                onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ""
                    if (file) handleImage(() => receiptToDataUrl(file))
                }}
            />
        </section>
    )
}
