"use client"

import { useState, useMemo } from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
    Plus,
    BellRing,
    Check,
    HelpCircle,
    Info,
    Loader2,
} from "lucide-react"
import { addDays, format, isSameDay } from "date-fns"
import { es } from "date-fns/locale"
import { NotificationsPopover } from "@/components/layout/notifications-popover"
import { useFormat } from "@/hooks/useFormat"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { useSettingsStore } from "@/hooks/useSettingsStore"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

export default function CleverRemindersPage() {
    const queryClient = useQueryClient()
    const { formatMoney } = useFormat()
    const [processingId, setProcessingId] = useState<string | null>(null)
    const [selectedDay, setSelectedDay] = useState<Date | null>(null)

    const { data, isLoading } = useQuery({
        queryKey: ["subscriptions-and-scheduled"],
        queryFn: async () => {
            const res = await fetch("/api/subscriptions")
            if (!res.ok) return { items: [] }
            return res.json()
        },
    })

    const rawItems: any[] = Array.isArray(data?.items) ? data.items : []

    const next14Days = useMemo(() => {
        const today = new Date()
        return Array.from({ length: 14 }, (_, i) => addDays(today, i))
    }, [])

    const totalToPay = useMemo(
        () => rawItems.reduce((sum, item) => sum + Math.abs(Number(item.amount || 0)), 0),
        [rawItems]
    )

    // Ajustes › Transacciones › Pagos programados (igual que en la app)
    const manualPayDateMode = useSettingsStore((s) => s.manualPayDateMode)
    const confirmAmountMode = useSettingsStore((s) => s.confirmAmountMode)
    const [asking, setAsking] = useState<{ item: any; amount: string } | null>(null)

    const startPay = (item: any) => {
        const hasAmount = Number(item.amount) > 0
        // Sin monto siempre se pregunta: no se registra un pago en cero
        if (confirmAmountMode === "always" || !hasAmount) {
            setAsking({ item, amount: hasAmount ? String(Math.abs(Number(item.amount))) : "" })
            return
        }
        void handleMarkPaid(item)
    }

    const handleMarkPaid = async (item: any, amount?: number) => {
        if (processingId) return
        setProcessingId(item.id)
        try {
            const res = await fetch("/api/subscriptions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "pay",
                    id: item.id,
                    source: item.source,
                    dateMode: manualPayDateMode,
                    ...(amount ? { amount } : {}),
                }),
            })
            if (!res.ok) throw new Error("No se pudo marcar como pagado")
            await queryClient.invalidateQueries({ queryKey: ["subscriptions-and-scheduled"] })
            await queryClient.invalidateQueries({ queryKey: ["transactions"] })
            toast.success(`Recordatorio "${item.title}" marcado como pagado`)
        } catch (err: any) {
            toast.error(err?.message || "Error al confirmar recordatorio")
        } finally {
            setProcessingId(null)
        }
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            {/* 1. CLEVER HERO BANNER WITH 14-DAY STRIP (Clever Screenshot 18) */}
            <section className="rounded-[2rem] bg-primary text-primary-foreground p-6 sm:p-7 shadow-lg shadow-primary/15 space-y-5">
                <div className="flex items-center justify-between gap-3">
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                        Recordatorios
                    </h1>

                    <div className="flex items-center gap-2">
                        <Link
                            href="/dashboard/lumio-ai"
                            className="h-9 w-9 rounded-full bg-white text-foreground flex items-center justify-center shadow-xs"
                        >
                            <HelpCircle className="h-4 w-4" />
                        </Link>
                        <Link
                            href="/dashboard/transactions/new?mode=UPCOMING"
                            className="h-9 w-9 rounded-full bg-white text-foreground hover:bg-white/90 flex items-center justify-center shadow-xs"
                            title="Crear recordatorio"
                        >
                            <Plus className="h-4.5 w-4.5" />
                        </Link>
                        <div className="bg-white text-foreground rounded-full h-9 w-9 flex items-center justify-center shadow-xs">
                            <NotificationsPopover />
                        </div>
                    </div>
                </div>

                {/* Inner White Card: Próximos 14 días */}
                <div className="rounded-3xl bg-card text-foreground p-5 sm:p-6 space-y-4 shadow-sm">
                    <div>
                        <h2 className="text-base font-black text-foreground">
                            Próximos 14 días
                        </h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            {rawItems.length}{" "}
                            {rawItems.length === 1 ? "pendiente" : "pendientes"} ·{" "}
                            {formatMoney(totalToPay, "PEN")} por pagar
                        </p>
                    </div>

                    {/* 14-Day Horizontal Strip */}
                    <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5 text-center">
                        {next14Days.map((day, idx) => {
                            const hasDue = rawItems.some((item) => {
                                const due = new Date(item.dueDate || Date.now())
                                return isSameDay(due, day)
                            })
                            const isSelected = selectedDay && isSameDay(selectedDay, day)

                            return (
                                <button
                                    key={day.toISOString()}
                                    type="button"
                                    onClick={() =>
                                        setSelectedDay(isSelected ? null : day)
                                    }
                                    className={cn(
                                        "py-2.5 px-1 rounded-2xl flex flex-col items-center justify-center transition-all cursor-pointer relative",
                                        idx === 0
                                            ? "bg-primary/14 text-primary font-black"
                                            : hasDue || isSelected
                                              ? "bg-sky-500/12 text-sky-700 dark:text-sky-300 font-black"
                                              : "hover:bg-muted/60 text-muted-foreground font-semibold"
                                    )}
                                >
                                    <span className="text-[10px] capitalize">
                                        {format(day, "EEEEEE", { locale: es })}
                                    </span>
                                    <span className="text-sm font-black text-foreground mt-0.5">
                                        {format(day, "d")}
                                    </span>
                                    {hasDue && (
                                        <span className="h-1.5 w-1.5 rounded-full bg-sky-500 mt-1" />
                                    )}
                                </button>
                            )
                        })}
                    </div>

                    <div className="pt-3 border-t border-border/50 flex items-center gap-2 text-xs text-muted-foreground">
                        <BellRing className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                        <span>Te avisamos con una notificación en este dispositivo.</span>
                    </div>
                </div>
            </section>

            {/* 2. ESTA SEMANA LIST (Clever Screenshot 18) */}
            <div className="space-y-3">
                <h2 className="text-sm font-black text-foreground px-1">
                    Esta semana{" "}
                    <span className="text-muted-foreground font-semibold">
                        · {rawItems.length}
                    </span>
                </h2>

                {isLoading ? (
                    <div className="py-12 flex justify-center">
                        <Loader2 className="h-7 w-7 animate-spin text-primary" />
                    </div>
                ) : rawItems.length === 0 ? (
                    <div className="rounded-3xl bg-card border border-border/70 p-8 text-center space-y-2 max-w-md">
                        <p className="text-sm font-extrabold text-foreground">
                            No tienes recordatorios pendientes esta semana
                        </p>
                        <p className="text-xs text-muted-foreground">
                            Crea recordatorios de alquiler, Netflix, servicios o vencimiento de tarjetas.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {rawItems.map((item) => {
                            const due = new Date(item.dueDate || Date.now())
                            const busy = processingId === item.id
                            return (
                                <div
                                    key={item.id}
                                    className="rounded-3xl bg-card border border-border/70 p-4 flex items-center justify-between gap-3 shadow-xs"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="h-12 w-12 rounded-2xl bg-sky-500/12 text-sky-600 flex flex-col items-center justify-center shrink-0 leading-none">
                                            <span className="text-sm font-black">
                                                {format(due, "d")}
                                            </span>
                                            <span className="text-[9px] font-extrabold uppercase mt-0.5">
                                                {format(due, "MMM", { locale: es })}
                                            </span>
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-extrabold text-foreground truncate">
                                                {item.title}
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                Mensual · {item.accountName || "Cuenta"}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2.5 shrink-0">
                                        <span className="text-sm font-black tabular-nums text-foreground">
                                            {formatMoney(item.amount, item.currencyCode)}
                                        </span>
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => startPay(item)}
                                            className="h-8 w-8 rounded-full border border-border hover:border-primary hover:bg-primary hover:text-primary-foreground flex items-center justify-center text-muted-foreground transition-colors cursor-pointer"
                                            title="Marcar como pagado"
                                        >
                                            {busy ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <Check className="h-4 w-4" />
                                            )}
                                        </button>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}

                <p className="text-xs text-muted-foreground flex items-center gap-1.5 px-1 pt-1">
                    <Info className="h-3.5 w-3.5 shrink-0" />
                    <span>
                        Marcarlo como pagado confirma tu recordatorio; si usas lectura de correo, el gasto también llega cuando tu banco te avisa.
                    </span>
                </p>
            </div>

            <Dialog open={Boolean(asking)} onOpenChange={(open) => !open && setAsking(null)}>
                <DialogContent className="sm:max-w-sm rounded-3xl">
                    <DialogHeader>
                        <DialogTitle className="font-black">¿Cuánto pagaste?</DialogTitle>
                        <DialogDescription className="text-xs">
                            Se registrará "{asking?.item.title}" con este monto.
                        </DialogDescription>
                    </DialogHeader>
                    <Input
                        autoFocus
                        aria-label="Monto a registrar"
                        inputMode="decimal"
                        type="number"
                        min="0"
                        value={asking?.amount ?? ""}
                        onChange={(e) => setAsking((prev) => (prev ? { ...prev, amount: e.target.value } : prev))}
                        placeholder="0.00"
                        className="h-12 rounded-2xl text-center text-lg font-black"
                    />
                    <DialogFooter>
                        <Button
                            type="button"
                            disabled={!(Number(asking?.amount) > 0)}
                            onClick={() => {
                                if (!asking) return
                                const { item, amount } = asking
                                setAsking(null)
                                void handleMarkPaid(item, Number(amount))
                            }}
                            className="rounded-xl font-bold"
                        >
                            Registrar pago
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
