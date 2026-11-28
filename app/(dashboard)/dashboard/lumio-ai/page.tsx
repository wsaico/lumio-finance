"use client"

import React, { useState, useEffect, useRef, Suspense } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import {
    ArrowLeft,
    Sparkles,
    Send,
    Mic,
    ImagePlus,
    LifeBuoy,
    Loader2,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { useUser } from "@/hooks/useUser"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

interface ChatMessage {
    id: string
    role: "user" | "assistant"
    text: string
}

const SUGGESTION_PILLS = [
    "Explícame cómo funciona la memoria",
    "Quiero registrar un gasto",
    "¿Cuánto gasté este mes?",
    "Siempre que gaste en Starbucks, ponlo en Comida y bebidas",
]

function LumioAiContent() {
    const searchParams = useSearchParams()
    const queryClient = useQueryClient()
    const { profile } = useUser()
    const firstName = profile?.full_name?.split(" ")[0] || "Wilber"

    const [messages, setMessages] = useState<ChatMessage[]>([
        {
            id: "welcome",
            role: "assistant",
            text: `¡Claro, ${firstName}! 💜 Te cuento cómo funciona la memoria de Lumio.\n\nLa memoria son las **reglas** que voy aprendiendo sobre cómo clasificar tus gastos. Por ejemplo, si me dices **"siempre que gaste en Starbucks, ponlo en Comida y Bebida"**, creo una regla y de ahí en adelante clasifico esos gastos solito, sin que me lo repitas.\n\n**Cómo funciona:**\n• Cada regla puede clasificar por **comercio, tarjeta o monto**.\n• Por defecto aplica a **todos tus gastos** (o solo a tu empresa, si la tuvieras).\n• Las puedes **crear, ver, editar y eliminar** cuando quieras.\n\nLa gestión de reglas la puedes hacer diciéndome algo como **"siempre que gaste en X, ponlo en Y"** o administrándolas tú mismo en **Memoria / Reglas** (/dashboard/memory).\n\n¿Quieres crear alguna regla, registrar un gasto al toque o tienes alguna duda puntual? 🙌`,
        },
    ])
    const [input, setInput] = useState("")
    const [sending, setSending] = useState(false)
    const [listening, setListening] = useState(false)
    const fileInputRef = useRef<HTMLInputElement | null>(null)
    const bottomRef = useRef<HTMLDivElement | null>(null)
    const initialQuerySent = useRef(false)

    const startVoiceInput = () => {
        if (typeof window === "undefined") return
        const SpeechRec =
            (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        if (!SpeechRec) {
            toast.info("Tu navegador no soporta dictado por voz. Escribe tu mensaje.")
            return
        }
        try {
            const recognition = new SpeechRec()
            recognition.lang = "es-PE"
            recognition.interimResults = false
            recognition.maxAlternatives = 1
            recognition.onstart = () => setListening(true)
            recognition.onend = () => setListening(false)
            recognition.onerror = () => {
                setListening(false)
                toast.error("No se pudo escuchar el micrófono")
            }
            recognition.onresult = (event: any) => {
                const transcript = event?.results?.[0]?.[0]?.transcript || ""
                if (transcript.trim()) {
                    setInput(transcript.trim())
                    sendMessage(transcript.trim())
                }
            }
            recognition.start()
        } catch {
            setListening(false)
        }
    }

    const sendMessage = async (textToSend: string) => {
        const clean = textToSend.trim()
        if (!clean || sending) return

        const userMsg: ChatMessage = {
            id: `u_${Date.now()}`,
            role: "user",
            text: clean,
        }
        setMessages((prev) => [...prev, userMsg])
        setInput("")
        setSending(true)

        try {
            const res = await fetch("/api/ai/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: clean }),
            })
            const data = await res.json()
            const replyText =
                data?.reply ||
                "Listo, procesé tu solicitud. ¿Te ayudo con algo más de tus finanzas?"

            setMessages((prev) => [
                ...prev,
                {
                    id: `a_${Date.now()}`,
                    role: "assistant",
                    text: replyText,
                },
            ])

            if (data?.actionType === "TX_CREATED" || data?.actionType === "RULE_CREATED") {
                await queryClient.invalidateQueries()
            }
        } catch {
            setMessages((prev) => [
                ...prev,
                {
                    id: `err_${Date.now()}`,
                    role: "assistant",
                    text: "Ocurrió un inconveniente temporal al consultar tus datos. Inténtalo de nuevo.",
                },
            ])
        } finally {
            setSending(false)
        }
    }

    useEffect(() => {
        const q = searchParams?.get("q")
        if (q && !initialQuerySent.current) {
            initialQuerySent.current = true
            sendMessage(q)
        }
    }, [searchParams])

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" })
    }, [messages])

    const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        setSending(true)
        try {
            const reader = new FileReader()
            reader.onload = async () => {
                const base64 = String(reader.result || "")
                setMessages((prev) => [
                    ...prev,
                    {
                        id: `img_${Date.now()}`,
                        role: "user",
                        text: `📷 Comprobante adjunto: ${file.name}`,
                    },
                ])
                const res = await fetch("/api/ai/scan-receipt", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ image: base64 }),
                })
                if (res.ok) {
                    const scanned = await res.json()
                    const amt = scanned.amount ? Number(scanned.amount).toFixed(2) : "0.00"
                    const vendor = scanned.vendor || "Comercio detectado"
                    setMessages((prev) => [
                        ...prev,
                        {
                            id: `scan_${Date.now()}`,
                            role: "assistant",
                            text: `¡Leí tu comprobante! 💜\n\n• **Comercio:** ${vendor}\n• **Monto:** ${scanned.currency || "PEN"} ${amt}\n• **Tipo:** ${scanned.walletApp || "Comprobante"}\n\nPara registrarlo ahora mismo, dime: **"Gasté ${amt} en ${vendor}"**.`,
                        },
                    ])
                } else {
                    toast.error("No se pudo leer la imagen del comprobante")
                }
                setSending(false)
            }
            reader.readAsDataURL(file)
        } catch {
            setSending(false)
        }
    }

    const formatRichText = (raw: string) => {
        return raw.split("\n").map((line, i) => {
            const parts = line.split(/(\*\*.*?\*\*)/g)
            return (
                <p key={i} className={cn(line.trim() === "" ? "h-2" : "leading-relaxed")}>
                    {parts.map((part, j) =>
                        part.startsWith("**") && part.endsWith("**") ? (
                            <strong key={j} className="font-extrabold text-foreground">
                                {part.slice(2, -2)}
                            </strong>
                        ) : (
                            <span key={j}>{part}</span>
                        )
                    )}
                </p>
            )
        })
    }

    return (
        <div className="rounded-[2rem] bg-card border border-border/70 shadow-sm flex flex-col h-[calc(100vh-120px)] lg:h-[calc(100vh-56px)] overflow-hidden animate-in fade-in duration-300">
            {/* TOP BAR (Clever Screenshot 14 & Mobile 1) */}
            <div className="px-5 py-4 border-b border-border/60 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <Link
                        href="/dashboard"
                        className="lg:hidden h-9 w-9 rounded-full border border-border/70 flex items-center justify-center text-foreground"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </Link>
                    <div className="h-9 w-9 rounded-full bg-primary/14 text-primary flex items-center justify-center">
                        <Sparkles className="h-4.5 w-4.5" />
                    </div>
                    <h1 className="text-lg font-black text-foreground">Lumio AI</h1>
                </div>

                <Link
                    href="/dashboard/memory"
                    className="h-9 w-9 rounded-full border border-border/70 hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground"
                    title="Ver reglas de Memoria"
                >
                    <LifeBuoy className="h-4 w-4" />
                </Link>
            </div>

            {/* CHAT THREAD */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 space-y-5 max-w-3xl w-full mx-auto">
                {messages.map((msg) => (
                    <div
                        key={msg.id}
                        className={cn(
                            "flex flex-col",
                            msg.role === "user" ? "items-end" : "items-start"
                        )}
                    >
                        <div
                            className={cn(
                                "max-w-[88%] sm:max-w-[78%] text-xs sm:text-sm",
                                msg.role === "user"
                                    ? "rounded-3xl bg-primary text-primary-foreground px-5 py-3 font-bold shadow-md shadow-primary/20"
                                    : "text-foreground space-y-1"
                            )}
                        >
                            {msg.role === "user" ? msg.text : formatRichText(msg.text)}
                        </div>
                    </div>
                ))}

                {/* Quick Suggestion Chips */}
                <div className="flex flex-wrap gap-2 pt-2">
                    {SUGGESTION_PILLS.map((pill) => (
                        <button
                            key={pill}
                            type="button"
                            onClick={() => sendMessage(pill)}
                            className="px-3.5 py-1.5 rounded-full bg-primary/10 hover:bg-primary/18 text-primary text-xs font-extrabold transition-colors cursor-pointer"
                        >
                            {pill}
                        </button>
                    ))}
                </div>
                <div ref={bottomRef} />
            </div>

            {/* BOTTOM COMPOSER (Clever Screenshot 14 & Mobile 1) */}
            <div className="p-4 sm:px-8 border-t border-border/50 bg-card">
                <form
                    onSubmit={(e) => {
                        e.preventDefault()
                        sendMessage(input)
                    }}
                    className="max-w-3xl mx-auto flex items-center gap-2.5"
                >
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleReceiptUpload}
                    />
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-10 w-10 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                        title="Subir captura de Yape, Plin o boleta"
                    >
                        <ImagePlus className="h-5 w-5" />
                    </button>

                    <Input
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Pregúntame sobre tus finanzas..."
                        className="h-12 rounded-full bg-muted/35 border-border/70 px-5 text-xs sm:text-sm"
                    />

                    <button
                        type={input.trim() ? "submit" : "button"}
                        onClick={!input.trim() ? startVoiceInput : undefined}
                        disabled={sending}
                        className={cn(
                            "h-12 w-12 rounded-full flex items-center justify-center shrink-0 shadow-lg transition-transform cursor-pointer",
                            listening
                                ? "bg-rose-500 text-white animate-pulse shadow-rose-500/35"
                                : "bg-primary text-primary-foreground shadow-primary/25 hover:scale-105"
                        )}
                        title={input.trim() ? "Enviar mensaje" : "Dictar por voz"}
                    >
                        {sending ? (
                            <Loader2 className="h-4.5 w-4.5 animate-spin" />
                        ) : input.trim() ? (
                            <Send className="h-4.5 w-4.5" />
                        ) : (
                            <Mic className="h-5 w-5" />
                        )}
                    </button>
                </form>
                <p className="text-[11px] text-center text-muted-foreground mt-2">
                    Lumio AI puede cometer errores. Revisa la información importante.
                </p>
            </div>
        </div>
    )
}

export default function LumioAiPage() {
    return (
        <Suspense fallback={<div className="h-96 rounded-[2rem] bg-card animate-pulse" />}>
            <LumioAiContent />
        </Suspense>
    )
}
