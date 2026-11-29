"use client"

import { useState } from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    Inbox,
    Sparkles,
    Check,
    X,
    Pencil,
    Mail,
    Loader2,
    MessageSquare,
} from "lucide-react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import type { ExtractedBankEmailTx } from "@/lib/server/bank-email-parser"
import { ForwardingSetup } from "@/components/email/forwarding-setup"

export default function PendingTransactionsPage() {
    const queryClient = useQueryClient()
    const [scanning, setScanning] = useState(false)
    const [acting, setActing] = useState(false)
    const [selectedIdx, setSelectedIdx] = useState(0)
    const [isEditingCard, setIsEditingCard] = useState(false)
    const [editVendor, setEditVendor] = useState("")
    const [editCategory, setEditCategory] = useState("")
    const [editProfile, setEditProfile] = useState<"PERSONAL" | "BUSINESS">("PERSONAL")

    const { data, isLoading } = useQuery({
        queryKey: ["email-sync-pending"],
        queryFn: async () => {
            const res = await fetch("/api/email-sync/scan")
            if (!res.ok) return { pending: [] }
            return res.json()
        },
    })

    const pendingList: ExtractedBankEmailTx[] = Array.isArray(data?.pending)
        ? data.pending
        : []

    const activeCard = pendingList[selectedIdx] || pendingList[0] || null

    const startEditing = (tx: ExtractedBankEmailTx) => {
        setEditVendor(tx.vendor)
        setEditCategory(tx.suggestedCategoryName)
        setEditProfile(tx.profileScope || "PERSONAL")
        setIsEditingCard(true)
    }

    const handleScanEmails = async () => {
        setScanning(true)
        try {
            const res = await fetch("/api/email-sync/scan", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({}),
            })
            if (!res.ok) throw new Error("Error al escanear correos")
            await queryClient.invalidateQueries({ queryKey: ["email-sync-pending"] })
            toast.success("Correos bancarios revisados")
        } catch (err: any) {
            toast.error(err?.message || "No se pudo revisar el correo")
        } finally {
            setScanning(false)
        }
    }

    const handleDecision = async (decision: "approve" | "reject") => {
        if (!activeCard || acting) return
        setActing(true)
        try {
            const payloadItem: ExtractedBankEmailTx = isEditingCard
                ? {
                      ...activeCard,
                      vendor: editVendor.trim() || activeCard.vendor,
                      suggestedCategoryName:
                          editCategory.trim() || activeCard.suggestedCategoryName,
                      profileScope: editProfile,
                  }
                : activeCard

            const res = await fetch("/api/email-sync/approve", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: decision === "approve" ? "approve" : "reject",
                    item: payloadItem,
                }),
            })
            if (!res.ok) throw new Error("No se pudo procesar el gasto")
            const result = await res.json()
            if (result.needsReview?.length) {
                toast.warning(result.needsReview[0].reason)
                return
            }
            setIsEditingCard(false)
            setSelectedIdx(0)
            await queryClient.invalidateQueries()
            toast.success(
                decision === "approve"
                    ? `Gasto en ${payloadItem.vendor} aprobado y registrado`
                    : "Gasto descartado"
            )
        } catch (err: any) {
            toast.error(err?.message || "Error al decidir")
        } finally {
            setActing(false)
        }
    }

    return (
        <div className="space-y-5 animate-in fade-in duration-300">
            {/* TOP HEADER (Clever Screenshot 9) */}
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Link
                        href="/dashboard"
                        className="h-10 w-10 rounded-full bg-card border border-border/70 hover:bg-muted flex items-center justify-center text-foreground shadow-xs"
                    >
                        <ArrowLeft className="h-4.5 w-4.5" />
                    </Link>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-black text-foreground leading-tight">
                            Gastos por aprobar
                        </h1>
                        <p className="text-xs text-muted-foreground font-medium">
                            {pendingList.length === 0
                                ? "Nada pendiente 🎉"
                                : `${pendingList.length} ${pendingList.length === 1 ? "pendiente" : "pendientes"} por revisar`}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={scanning}
                        onClick={handleScanEmails}
                        className="rounded-full font-bold text-xs h-9 px-4 bg-card gap-1.5"
                    >
                        {scanning ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                            <Mail className="h-3.5 w-3.5 text-primary" />
                        )}
                        <span>Buscar en correo</span>
                    </Button>
                    <Link
                        href="/dashboard"
                        className="px-4 py-2 rounded-full bg-card border border-border/70 text-xs font-bold text-muted-foreground hover:text-foreground shadow-xs"
                    >
                        Más tarde
                    </Link>
                </div>
            </div>

            {/* 3-COLUMN APPROVAL WORKSPACE (Clever Screenshot 9) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start min-h-[72vh]">
                {/* LEFT COLUMN: Por revisar list */}
                <div className="lg:col-span-3 rounded-3xl bg-card border border-border/70 p-4 min-h-[420px] flex flex-col shadow-xs">
                    <div className="flex items-center justify-between pb-3 border-b border-border/50">
                        <span className="text-xs font-extrabold text-foreground">Por revisar</span>
                        <span className="h-6 min-w-[24px] px-1.5 rounded-full bg-primary/14 text-primary text-xs font-black flex items-center justify-center">
                            {pendingList.length}
                        </span>
                    </div>

                    {pendingList.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground py-12">
                            Sin pendientes.
                        </div>
                    ) : (
                        <div className="divide-y divide-border/50 mt-2 overflow-y-auto max-h-[500px]">
                            {pendingList.map((item, idx) => {
                                const active = activeCard?.id === item.id
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => {
                                            setSelectedIdx(idx)
                                            setIsEditingCard(false)
                                        }}
                                        className={cn(
                                            "w-full text-left p-3 rounded-2xl transition-colors flex items-center justify-between gap-2 cursor-pointer",
                                            active ? "bg-primary/10" : "hover:bg-muted/50"
                                        )}
                                    >
                                        <div className="min-w-0">
                                            <p className="text-xs font-extrabold text-foreground truncate">
                                                {item.vendor}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground truncate">
                                                {item.suggestedCategoryName} · {item.sourceLabel}
                                            </p>
                                        </div>
                                        <span className="text-xs font-black tabular-nums text-foreground shrink-0">
                                            S/ {Number(item.amount).toFixed(2)}
                                        </span>
                                    </button>
                                )
                            })}
                        </div>
                    )}
                </div>

                {/* CENTER COLUMN: Interactive Swipe/Decision Card or Empty State */}
                <div className="lg:col-span-6 flex flex-col items-center justify-center min-h-[420px]">
                    {isLoading ? (
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    ) : !activeCard ? (
                        <div className="text-center space-y-4 max-w-sm py-12">
                            <div className="h-16 w-16 rounded-full bg-primary/14 text-primary flex items-center justify-center mx-auto">
                                <Inbox className="h-7 w-7" />
                            </div>
                            <div className="space-y-1.5">
                                <h2 className="text-lg font-black text-foreground">
                                    Nada por aprobar
                                </h2>
                                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                                    Cuando Kolqi detecte un gasto en tu correo, te llegará aquí como una tarjeta para deslizar.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                                <Link
                                    href="/dashboard/kolqi-ai"
                                    className="px-5 py-2.5 rounded-full bg-card border border-border/80 hover:border-primary/40 text-xs font-extrabold text-foreground shadow-xs"
                                >
                                    Hablar con Kolqi
                                </Link>
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={scanning}
                                    onClick={handleScanEmails}
                                    className="rounded-full font-extrabold text-xs px-5 h-9"
                                >
                                    Simular detección de correo
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <div className="w-full max-w-md rounded-[2rem] bg-card border border-border/80 shadow-xl p-6 space-y-5">
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                                <span className="px-2.5 py-1 rounded-full bg-primary/10 text-primary font-extrabold">
                                    Detectado en {activeCard.bankName}
                                </span>
                                <span>
                                    {format(
                                        new Date(activeCard.transactionDate),
                                        "d MMM · h:mm a",
                                        { locale: es }
                                    )}
                                </span>
                            </div>

                            {isEditingCard ? (
                                <div className="space-y-3 pt-1">
                                    <div className="space-y-1">
                                        <label className="text-[11px] font-bold uppercase text-muted-foreground">
                                            Comercio
                                        </label>
                                        <Input
                                            value={editVendor}
                                            onChange={(e) => setEditVendor(e.target.value)}
                                            className="rounded-xl h-10 font-bold"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-[11px] font-bold uppercase text-muted-foreground">
                                            Categoría
                                        </label>
                                        <Input
                                            value={editCategory}
                                            onChange={(e) => setEditCategory(e.target.value)}
                                            className="rounded-xl h-10"
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 pt-1">
                                        {(["PERSONAL", "BUSINESS"] as const).map((p) => (
                                            <button
                                                key={p}
                                                type="button"
                                                onClick={() => setEditProfile(p)}
                                                className={cn(
                                                    "py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer",
                                                    editProfile === p
                                                        ? "bg-primary text-primary-foreground border-primary"
                                                        : "bg-muted/40 text-muted-foreground border-border"
                                                )}
                                            >
                                                {p === "PERSONAL" ? "👤 Personal" : "🏢 Empresa"}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <div className="text-center space-y-2 py-3">
                                    <p className="text-3xl sm:text-4xl font-black tabular-nums text-foreground">
                                        {activeCard.currencyCode === "USD" ? "USD " : "S/ "}
                                        {Number(activeCard.amount).toFixed(2)}
                                    </p>
                                    <h3 className="text-lg font-black text-foreground">
                                        {activeCard.vendor}
                                    </h3>
                                    <div className="flex items-center justify-center gap-2 pt-1">
                                        <span
                                            className="px-3 py-1 rounded-full text-xs font-bold"
                                            style={{
                                                backgroundColor: `${activeCard.suggestedCategoryColor || "#F43F5E"}18`,
                                                color:
                                                    activeCard.suggestedCategoryColor || "#F43F5E",
                                            }}
                                        >
                                            {activeCard.suggestedCategoryName}
                                        </span>
                                        <span className="px-3 py-1 rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                                            {activeCard.sourceLabel}
                                        </span>
                                    </div>
                                </div>
                            )}

                            {/* 4 Clever Action Controls (← Reject | ↑ Edit | ✨ AI | → Approve) */}
                            <div className="grid grid-cols-4 gap-2 pt-2 border-t border-border/60">
                                <button
                                    type="button"
                                    disabled={acting}
                                    onClick={() => handleDecision("reject")}
                                    className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 text-[11px] font-extrabold transition-colors cursor-pointer"
                                >
                                    <X className="h-4 w-4" />
                                    <span>Descartar</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() =>
                                        isEditingCard
                                            ? setIsEditingCard(false)
                                            : startEditing(activeCard)
                                    }
                                    className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-muted/60 hover:bg-muted text-foreground text-[11px] font-extrabold transition-colors cursor-pointer"
                                >
                                    <Pencil className="h-4 w-4" />
                                    <span>{isEditingCard ? "Ver" : "Editar"}</span>
                                </button>

                                <Link
                                    href={`/dashboard/kolqi-ai?q=${encodeURIComponent(`Siempre que gaste en ${activeCard.vendor}, ponlo en ${activeCard.suggestedCategoryName}`)}`}
                                    className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-primary/10 hover:bg-primary/20 text-primary text-[11px] font-extrabold transition-colors"
                                >
                                    <Sparkles className="h-4 w-4" />
                                    <span>Regla IA</span>
                                </Link>

                                <button
                                    type="button"
                                    disabled={acting}
                                    onClick={() => handleDecision("approve")}
                                    className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl bg-primary text-primary-foreground hover:bg-primary/90 text-[11px] font-extrabold shadow-md shadow-primary/25 transition-colors cursor-pointer"
                                >
                                    <Check className="h-4 w-4 stroke-[2.75]" />
                                    <span>Guardar</span>
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* RIGHT COLUMN: CÓMO FUNCIONA (Clever Screenshot 9) */}
                <div className="lg:col-span-3 rounded-3xl bg-card border border-border/70 p-5 space-y-4 shadow-xs">
                    <p className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
                        CÓMO FUNCIONA
                    </p>

                    <div className="space-y-3.5 text-xs">
                        <div className="flex items-start gap-2.5">
                            <ArrowRight className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                            <p className="text-foreground font-medium leading-relaxed">
                                Guarda el gasto tal como lo leyó Kolqi.
                            </p>
                        </div>

                        <div className="flex items-start gap-2.5">
                            <ArrowLeft className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                            <p className="text-foreground font-medium leading-relaxed">
                                Lo descarta para siempre — no se registra.
                            </p>
                        </div>

                        <div className="flex items-start gap-2.5">
                            <ArrowUp className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                            <p className="text-foreground font-medium leading-relaxed">
                                Abre el editor para corregirlo antes de decidir.
                            </p>
                        </div>

                        <div className="flex items-start gap-2.5">
                            <Sparkles className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                            <p className="text-foreground font-medium leading-relaxed">
                                Toca el chat de la tarjeta para corregirlo con Kolqi, por texto o voz.
                            </p>
                        </div>
                    </div>

                    <div className="pt-3 border-t border-border/50 flex items-start gap-2 text-[11px] text-muted-foreground">
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>Resolverlo aquí lo resuelve en todos tus dispositivos.</span>
                    </div>
                </div>
            </div>

            {/* Reenvío automático: la forma sin permisos de lectura de llevar los avisos a Kolqi */}
            <ForwardingSetup className="scroll-mt-24" id="reenvio" />
        </div>
    )
}
