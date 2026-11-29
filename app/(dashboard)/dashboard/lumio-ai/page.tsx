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
import { cn } from "@/lib/utils"
import { RECEIPT_ACCEPT, receiptToDataUrl } from "@/lib/capture/media"
import { useVoiceRecorder } from "@/hooks/useVoiceRecorder"

interface ChatMessage {
    id: string
    role: "user" | "assistant"
    text: string
    /** Propuesta pendiente de confirmar */
    confirm?:
        | { kind: "transaction"; draft: any }
        | { kind: "rule"; rule: any }
        | { kind: "budget" | "goal" | "reminder" | "account"; draft: any; title: string; lines: string[]; button: string }
    /** Dónde ver lo que se acaba de crear */
    link?: { href: string; label: string }
}

const CREATED_LINKS: Record<string, { href: string; label: string }> = {
    budget: { href: "/dashboard/budgets", label: "Ver presupuestos" },
    goal: { href: "/dashboard/savings-goals", label: "Ver metas" },
    reminder: { href: "/dashboard/subscriptions", label: "Ver recordatorios" },
    account: { href: "/dashboard/accounts", label: "Ver cuentas" },
}

const SUGGESTION_PILLS = [
    "¿Cuánto gasté este mes?",
    "Crea un presupuesto",
    "Crea una meta de ahorro",
    "Crea un recordatorio de pago",
    "Crea una cuenta",
    "Siempre que gaste en Starbucks, ponlo en Comida y bebidas",
]

function LumioAiContent() {
    const searchParams = useSearchParams()
    const queryClient = useQueryClient()
    const { profile } = useUser()
    const firstName = profile?.full_name?.split(" ")[0] || "amigo"

    const [messages, setMessages] = useState<ChatMessage[]>([
        {
            id: "welcome",
            role: "assistant",
            text: `Hola, ${firstName}. Cuéntame un gasto o pídeme crear un **presupuesto**, una **meta**, un **recordatorio**, una **cuenta** o una **regla**.\n\nAntes de guardar siempre te pido confirmar.`,
        },
    ])
    const [input, setInput] = useState("")
    const [sending, setSending] = useState(false)
    const fileInputRef = useRef<HTMLInputElement | null>(null)
    const bottomRef = useRef<HTMLDivElement | null>(null)
    const initialQuerySent = useRef(false)

    const addMessage = (message: Omit<ChatMessage, "id">) =>
        setMessages((prev) => [...prev, { id: crypto.randomUUID(), ...message }])

    const callChat = async (body: Record<string, unknown>) => {
        const res = await fetch("/api/ai/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                ...body,
                history: messages
                    .filter((m) => m.id !== "welcome")
                    .slice(-4)
                    .map((m) => ({ role: m.role, text: m.text })),
            }),
        })
        const data = await res.json()
        if (!res.ok && !data.reply) throw new Error(data.error || "No se pudo procesar")
        return data
    }

    const runChat = async (body: Record<string, unknown>) => {
        setSending(true)
        try {
            const data = await callChat(body)
            if (data.transcript) addMessage({ role: "user", text: `🎙️ ${data.transcript}` })
            addMessage({
                role: "assistant",
                text: data.reply,
                confirm:
                    data.actionType === "CONFIRM_TX"
                        ? { kind: "transaction", draft: data.draft }
                        : data.actionType === "CONFIRM_RULE"
                          ? { kind: "rule", rule: data.rule }
                          : data.actionType === "CONFIRM_ACTION"
                            ? data.proposal
                            : undefined,
                link:
                    data.actionType === "ACTION_CREATED"
                        ? CREATED_LINKS[(body.confirm as { kind: string }).kind]
                        : undefined,
            })
            if (["TX_CREATED", "RULE_CREATED", "ACTION_CREATED"].includes(data.actionType)) {
                await queryClient.invalidateQueries()
            }
            return true
        } catch {
            addMessage({
                role: "assistant",
                text: "Ocurrió un inconveniente temporal. Inténtalo de nuevo.",
            })
            return false
        } finally {
            setSending(false)
        }
    }

    const sendMessage = async (textToSend: string) => {
        const clean = textToSend.trim()
        if (!clean || sending) return
        addMessage({ role: "user", text: clean })
        setInput("")
        await runChat({ message: clean })
    }

    const resolveProposal = async (message: ChatMessage, accept: boolean) => {
        if (!message.confirm || sending) return
        const clearProposal = () =>
            setMessages((prev) =>
                prev.map((m) => (m.id === message.id ? { ...m, confirm: undefined } : m))
            )
        if (!accept) {
            clearProposal()
            addMessage({ role: "assistant", text: "Descartado. No guardé nada." })
            return
        }
        // Si falla, la propuesta queda para reintentar (el servidor no duplica)
        if (await runChat({ confirm: message.confirm })) clearProposal()
    }

    const { recording, toggle: toggleRecording } = useVoiceRecorder((audio) => runChat({ audio }))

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
        e.target.value = ""
        if (!file) return
        setSending(true)
        addMessage({ role: "user", text: `📷 Comprobante: ${file.name}` })
        try {
            const res = await fetch("/api/ai/scan-receipt", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ image: await receiptToDataUrl(file) }),
            })
            const scanned = await res.json()
            if (!res.ok || !scanned.amount) throw new Error()
            const description = scanned.vendor || scanned.description || "Comprobante"
            const warning = scanned.possibleDuplicate
                ? `\n\n⚠️ Posible duplicado: ${scanned.possibleDuplicate.reason}`
                : ""
            addMessage({
                role: "assistant",
                text: `Leí tu comprobante:\n\n• **Comercio:** ${description}\n• **Monto:** ${scanned.currency} ${Number(scanned.amount).toFixed(2)}\n• **Fecha:** ${scanned.date || "hoy"}${warning}`,
                confirm: {
                    kind: "transaction",
                    draft: {
                        id: crypto.randomUUID(),
                        type: scanned.transactionType === "INCOME" ? "INCOME" : "EXPENSE",
                        amount: scanned.amount,
                        currency: scanned.currency || "PEN",
                        description: String(description).slice(0, 120),
                        categoryName: "Otros",
                        date: scanned.date || null,
                        documentKind: scanned.receiptType || scanned.walletApp || undefined,
                        documentNumber: scanned.receiptNumber || scanned.operationNumber || undefined,
                        supplier: scanned.vendor || undefined,
                    },
                },
            })
        } catch {
            addMessage({ role: "assistant", text: "No pude leer el comprobante. Prueba con otra foto o PDF (máximo 3 MB)." })
        } finally {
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
                        {msg.link && (
                            <Link href={msg.link.href} className="mt-2 text-xs font-extrabold text-primary underline">
                                {msg.link.label}
                            </Link>
                        )}
                        {msg.confirm && (
                            <div className="mt-2 w-full max-w-[420px] rounded-2xl border border-border/70 bg-muted/30 p-4 text-xs sm:text-sm">
                                {msg.confirm.kind === "transaction" && (
                                    <p className="font-bold mb-3">
                                        {msg.confirm.draft.type === "INCOME" ? "Ingreso" : "Gasto"} ·{" "}
                                        {msg.confirm.draft.currency} {Number(msg.confirm.draft.amount).toFixed(2)} ·{" "}
                                        {msg.confirm.draft.description} · {msg.confirm.draft.categoryName}
                                        {msg.confirm.draft.date ? ` · ${msg.confirm.draft.date}` : ""}
                                    </p>
                                )}
                                {"lines" in msg.confirm && (
                                    <div className="mb-3 space-y-0.5">
                                        <p className="font-black">{msg.confirm.title}</p>
                                        {msg.confirm.lines.map((line) => (
                                            <p key={line} className="text-muted-foreground">{line}</p>
                                        ))}
                                    </div>
                                )}
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        disabled={sending}
                                        onClick={() => resolveProposal(msg, true)}
                                        className="h-9 px-4 rounded-full bg-primary text-primary-foreground font-extrabold text-xs cursor-pointer disabled:opacity-50"
                                    >
                                        {"button" in msg.confirm
                                            ? msg.confirm.button
                                            : msg.confirm.kind === "rule"
                                              ? "Guardar regla"
                                              : "Registrar"}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={sending}
                                        onClick={() => resolveProposal(msg, false)}
                                        className="h-9 px-4 rounded-full border border-border font-extrabold text-xs cursor-pointer disabled:opacity-50"
                                    >
                                        Descartar
                                    </button>
                                </div>
                            </div>
                        )}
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
                        accept={RECEIPT_ACCEPT}
                        className="hidden"
                        onChange={handleReceiptUpload}
                    />
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-10 w-10 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                        title="Subir captura, boleta o factura (foto o PDF)"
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
                        onClick={!input.trim() ? toggleRecording : undefined}
                        disabled={sending}
                        className={cn(
                            "h-12 w-12 rounded-full flex items-center justify-center shrink-0 shadow-lg transition-transform cursor-pointer",
                            recording
                                ? "bg-rose-500 text-white animate-pulse shadow-rose-500/35"
                                : "bg-primary text-primary-foreground shadow-primary/25 hover:scale-105"
                        )}
                        title={input.trim() ? "Enviar mensaje" : recording ? "Detener" : "Dictar por voz"}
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
