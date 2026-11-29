"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
    Banknote,
    Bell,
    CalendarClock,
    ChevronRight,
    CreditCard,
    Eye,
    EyeOff,
    Landmark,
    Mail,
    PiggyBank,
    Plus,
    Settings,
    ShieldCheck,
    Smartphone,
    Zap,
} from "lucide-react"
import { toast } from "sonner"
import type { Overview } from "@/lib/finance/overview"
import { CategoryIcon } from "@/components/icons/category-icon"
import { HelpButton } from "@/components/ui/help-button"
import { Switch } from "@/components/ui/switch"
import { EmailImportReviewModal } from "@/components/dashboard/email-import-review-modal"
import { getCurrencySymbol } from "@/lib/currencies"
import { cn } from "@/lib/utils"

type HomeData = Overview & { firstName: string | null }

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"]
const monthName = (month: string) =>
    new Date(`${month}-15T12:00:00Z`).toLocaleDateString("es-PE", { month: "long", timeZone: "UTC" })

const cardColor = (account: HomeData["accounts"][number]) => {
    const name = `${account.name} ${account.bankName || ""}`.toLowerCase()
    if (name.includes("yape")) return "#6D2077"
    if (name.includes("plin")) return "#00857A"
    if (name.includes("bcp") || name.includes("crédito del perú")) return "#002A8D"
    if (name.includes("interbank")) return "#00703C"
    if (name.includes("bbva")) return "#072146"
    if (name.includes("scotia")) return "#B50D14"
    return account.color || "#3C3489"
}
const cardIcon = (account: HomeData["accounts"][number]) => {
    if (account.isCredit) return CreditCard
    if (account.isSavings) return PiggyBank
    if (account.type === "DIGITAL") return Smartphone
    if (account.type === "CASH") return Banknote
    return Landmark
}

const card = "rounded-[1.75rem] bg-card border border-border/70 shadow-sm p-5"

export function HomeView() {
    const queryClient = useQueryClient()
    const [hidden, setHidden] = useState(false)
    const [importOpen, setImportOpen] = useState(false)

    const { data, isLoading, isError, refetch } = useQuery<HomeData>({
        // Prefijo "transactions": se refresca con cualquier cambio de movimientos
        queryKey: ["transactions", "overview"],
        queryFn: async () => {
            const res = await fetch("/api/overview")
            if (!res.ok) throw new Error("No se pudo cargar el resumen")
            return res.json()
        },
    })

    const { data: email } = useQuery<any>({
        queryKey: ["email-sync-pending"],
        queryFn: async () => {
            const res = await fetch("/api/email-sync/scan")
            if (!res.ok) return null
            return res.json()
        },
    })

    useEffect(() => {
        const open = () => setImportOpen(true)
        window.addEventListener("lumio:open-email-import-modal", open)
        return () => window.removeEventListener("lumio:open-email-import-modal", open)
    }, [])

    const toggleHandsFree = async (enabled: boolean) => {
        const res = await fetch("/api/memory", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggle_hands_free", enabled }),
        })
        if (!res.ok) {
            toast.error("No se pudo actualizar el Modo Manos Libres")
            return
        }
        await queryClient.invalidateQueries({ queryKey: ["email-sync-pending"] })
        toast.success(enabled ? "Manos libres activado" : "Manos libres desactivado")
    }

    if (isLoading) {
        return (
            <div className="space-y-4 animate-pulse" aria-busy="true">
                <div className="h-56 rounded-[2rem] bg-primary/20" />
                <div className="h-32 rounded-[1.75rem] bg-card" />
                <div className="h-48 rounded-[1.75rem] bg-card" />
            </div>
        )
    }
    if (isError || !data) {
        return (
            <div className={cn(card, "text-center space-y-3")}>
                <p className="font-black">No pudimos cargar tu resumen</p>
                <button type="button" onClick={() => refetch()} className="text-sm font-extrabold text-primary cursor-pointer">
                    Reintentar
                </button>
            </div>
        )
    }

    const symbol = getCurrencySymbol(data.currency)
    const money = (value: number, decimals = 0) =>
        hidden
            ? `${symbol} ••••`
            : `${value < 0 ? "-" : ""}${symbol} ${Math.abs(value).toLocaleString("es-PE", {
                  minimumFractionDigits: decimals,
                  maximumFractionDigits: decimals,
              })}`
    const barTotal = Math.max(data.income, data.spent + data.toPay, 1)
    const share = (value: number) => `${Math.max(0, (value / barTotal) * 100)}%`
    const chartMax = Math.max(1, ...data.history.flatMap((h) => [h.income, h.expense]))
    const pending = email?.pending?.length || 0
    const nextPayment = data.upcoming[0]
    const heroButton = "h-10 w-10 rounded-full bg-white text-primary flex items-center justify-center cursor-pointer shrink-0"

    return (
        <div className="space-y-4 pb-24 animate-in fade-in duration-300">
            {/* CUÁNTO QUEDA */}
            <section className="rounded-[2rem] bg-primary text-primary-foreground p-5 sm:p-7 shadow-lg shadow-primary/20">
                <div className="flex items-center justify-between gap-2">
                    <p className="font-bold truncate">Hola{data.firstName ? `, ${data.firstName}` : ""}</p>
                    <div className="flex gap-2">
                        <button type="button" onClick={() => setHidden((v) => !v)} aria-label={hidden ? "Mostrar montos" : "Ocultar montos"} className={heroButton}>
                            {hidden ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                        </button>
                        <HelpButton
                            title="Tu Inicio"
                            className={heroButton}
                            lines={[
                                "Te queda = lo que entró este mes, menos lo gastado y los pagos programados.",
                                "Transferencias, préstamos y ajustes de saldo no cuentan como gasto ni ingreso.",
                                "El colchón usa las cuentas de ahorro frente a tu gasto básico mensual.",
                            ]}
                        />
                        <Link href="/dashboard/subscriptions" aria-label="Recordatorios" className={heroButton}>
                            <Bell className="h-4.5 w-4.5" />
                        </Link>
                        <Link href="/dashboard/settings" aria-label="Ajustes" className={heroButton}>
                            <Settings className="h-4.5 w-4.5" />
                        </Link>
                    </div>
                </div>

                {data.income > 0 ? (
                    <>
                        <p className="mt-5 text-sm">{data.free >= 0 ? `Te queda de ${monthName(data.month)}` : `Te pasaste en ${monthName(data.month)}`}</p>
                        <p className="text-4xl sm:text-5xl font-black tabular-nums">{money(data.free)}</p>
                        <p className="text-sm">
                            {data.free >= 0
                                ? `${money(data.perDay || 0)} al día por ${data.daysLeft} ${data.daysLeft === 1 ? "día" : "días"}`
                                : "Tus gastos y pagos superan lo que entró."}
                        </p>
                    </>
                ) : (
                    <>
                        <p className="mt-5 text-sm">Gastado en {monthName(data.month)}</p>
                        <p className="text-4xl sm:text-5xl font-black tabular-nums">{money(data.spent)}</p>
                        <p className="text-sm">Registra tus ingresos del mes para saber cuánto te queda.</p>
                    </>
                )}

                <div className="mt-4 flex h-2.5 rounded-full overflow-hidden bg-black/30 gap-0.5" aria-hidden>
                    <div className="bg-white" style={{ width: share(data.spent) }} />
                    <div className="bg-white/55" style={{ width: share(data.toPay) }} />
                </div>
                <div className="mt-2 flex flex-wrap justify-between gap-x-4 text-xs font-semibold">
                    <span>Gastado {money(data.spent)}</span>
                    <span>Por pagar {money(data.toPay)}</span>
                    <span>Entró {money(data.income)}</span>
                </div>
                {data.otherCurrencies.map((other) => (
                    <p key={other.code} className="mt-2 text-xs">
                        Además gastaste {getCurrencySymbol(other.code)} {hidden ? "••••" : other.spent.toFixed(2)} ({other.code}).
                    </p>
                ))}
            </section>

            {/* CUENTAS: tarjetas deslizables */}
            <section className="space-y-2">
                <div className="flex items-baseline justify-between px-1">
                    <h2 className="font-black">Tus cuentas</h2>
                    <p className="text-xs text-muted-foreground font-bold">Tienes {money(data.totalInAccounts, 2)}</p>
                </div>
                <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1">
                    {data.accounts.map((account) => {
                        const Icon = cardIcon(account)
                        return (
                            <Link
                                key={account.id}
                                href={`/dashboard/accounts/${account.id}`}
                                className="snap-start shrink-0 w-[78%] sm:w-[260px] h-[136px] rounded-3xl p-4 text-white flex flex-col justify-between"
                                style={{ backgroundColor: cardColor(account) }}
                            >
                                <span className="flex items-center justify-between gap-2">
                                    <span className="font-extrabold truncate">{account.name}</span>
                                    <Icon className="h-5 w-5 shrink-0" />
                                </span>
                                <span className="flex items-end justify-between gap-2">
                                    <span>
                                        <span className="block text-xs">{account.isCredit ? "Debes" : "Saldo"}</span>
                                        <span className="block text-2xl font-black tabular-nums">
                                            {hidden ? "••••" : `${getCurrencySymbol(account.currency)} ${account.amount.toLocaleString("es-PE", { minimumFractionDigits: 2 })}`}
                                        </span>
                                    </span>
                                    <span className="text-xs text-right">
                                        {account.isCredit && account.paymentDueDay
                                            ? `Paga el día ${account.paymentDueDay}`
                                            : account.lastFour
                                              ? `•••• ${account.lastFour}`
                                              : ""}
                                    </span>
                                </span>
                            </Link>
                        )
                    })}
                    <Link
                        href="/dashboard/accounts"
                        className="snap-start shrink-0 w-[140px] h-[136px] rounded-3xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-2 text-sm font-extrabold text-muted-foreground hover:text-primary"
                    >
                        <Plus className="h-6 w-6" />
                        Añadir
                    </Link>
                </div>
            </section>

            <div className="grid gap-4 lg:grid-cols-2">
                {/* INGRESOS VS GASTOS */}
                <section className={card}>
                    <div className="flex items-center justify-between">
                        <h2 className="font-black">Ingresos vs gastos</h2>
                        <Link href="/dashboard/analysis" className="inline-flex items-center text-xs font-extrabold text-primary">
                            Análisis <ChevronRight className="h-4 w-4" />
                        </Link>
                    </div>
                    <div className="flex gap-6 mt-3 text-xs text-muted-foreground font-bold">
                        <p>
                            Entró <span className="block text-base font-black text-emerald-600 dark:text-emerald-400">{money(data.income)}</span>
                        </p>
                        <p>
                            Salió <span className="block text-base font-black text-rose-600 dark:text-rose-400">{money(data.spent)}</span>
                        </p>
                    </div>
                    <div className="mt-3 flex justify-between items-end gap-2">
                        {data.history.map((h) => (
                            <div key={h.month} className="flex flex-col items-center gap-1">
                                <div className="flex items-end gap-1 h-24" title={hidden ? undefined : `Entró ${money(h.income)} · Salió ${money(h.expense)}`}>
                                    <div className="w-3 rounded-t-md bg-emerald-500" style={{ height: `${(h.income / chartMax) * 100}%` }} />
                                    <div className="w-3 rounded-t-md bg-orange-500" style={{ height: `${(h.expense / chartMax) * 100}%` }} />
                                </div>
                                <span className="text-[11px] text-muted-foreground font-bold">{MONTHS[Number(h.month.slice(5)) - 1]}</span>
                            </div>
                        ))}
                    </div>
                    {data.changeVsPrevious !== null && (
                        <p className="mt-3 text-xs font-bold">
                            {data.changeVsPrevious <= 0
                                ? `Gastas ${Math.abs(data.changeVsPrevious)}% menos que el mes pasado a esta fecha.`
                                : `Gastas ${data.changeVsPrevious}% más que el mes pasado a esta fecha.`}
                        </p>
                    )}
                </section>

                {/* COLCHÓN */}
                <section className={card}>
                    <div className="flex items-center gap-3">
                        <span className="h-11 w-11 rounded-2xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                            <ShieldCheck className="h-5 w-5" />
                        </span>
                        <div className="flex-1 min-w-0">
                            <h2 className="font-black">Colchón financiero</h2>
                            <p className="text-xs text-muted-foreground font-semibold">
                                {data.cushion.available ? `Tu ahorro cubre ${data.cushion.months} meses` : data.cushion.reason}
                            </p>
                        </div>
                        {data.cushion.available && <p className="font-black tabular-nums">{money(data.cushion.saved)}</p>}
                    </div>
                    {data.cushion.available && (
                        <>
                            <div className="grid grid-cols-6 gap-1 mt-4" aria-hidden>
                                {Array.from({ length: data.cushion.targetMonths }, (_, i) => (
                                    <div
                                        key={i}
                                        className={cn("h-2.5 rounded-full", data.cushion.available && i < Math.floor(data.cushion.months) ? "bg-emerald-500" : "bg-muted")}
                                    />
                                ))}
                            </div>
                            <p className="mt-2 text-xs text-muted-foreground font-semibold">
                                {data.cushion.missing > 0
                                    ? `Meta de ${data.cushion.targetMonths} meses: faltan ${money(data.cushion.missing)}`
                                    : "Meta cumplida."}
                            </p>
                        </>
                    )}
                </section>

                {/* ATENCIÓN */}
                <section className={cn(card, "space-y-3")}>
                    <h2 className="font-black">Necesita tu atención</h2>
                    {pending > 0 && (
                        <Link href="/dashboard/pending" className="flex items-center gap-3">
                            <span className="h-10 w-10 rounded-2xl bg-sky-500/15 text-sky-600 flex items-center justify-center shrink-0">
                                <Mail className="h-5 w-5" />
                            </span>
                            <span className="flex-1 text-sm font-bold">
                                {pending} {pending === 1 ? "gasto" : "gastos"} por aprobar
                            </span>
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        </Link>
                    )}
                    {nextPayment && (
                        <Link href="/dashboard/subscriptions" className="flex items-center gap-3">
                            <span className="h-10 w-10 rounded-2xl bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
                                <CalendarClock className="h-5 w-5" />
                            </span>
                            <span className="flex-1 min-w-0">
                                <span className="block text-sm font-bold truncate">{nextPayment.title}</span>
                                <span className="block text-xs text-muted-foreground">
                                    Vence {nextPayment.dueDate.split("-").reverse().join("/")} · {money(nextPayment.amount, 2)}
                                </span>
                            </span>
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        </Link>
                    )}
                    {!pending && !nextPayment && <p className="text-sm text-muted-foreground font-semibold">Estás al día.</p>}
                    <div className="flex items-center gap-3 border-t border-border/60 pt-3">
                        <span className="h-10 w-10 rounded-2xl bg-primary/12 text-primary flex items-center justify-center shrink-0">
                            <Zap className="h-5 w-5" />
                        </span>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold">Manos libres</p>
                            <p className="text-xs text-muted-foreground">
                                {email?.gmailConnected ? "Registra solo los gastos de tu correo." : "Conecta tu correo para activarlo."}
                            </p>
                        </div>
                        {email?.gmailConnected ? (
                            <Switch aria-label="Manos libres" checked={Boolean(email.handsFreeMode)} onCheckedChange={toggleHandsFree} />
                        ) : (
                            <button type="button" onClick={() => setImportOpen(true)} className="text-xs font-extrabold text-primary cursor-pointer">
                                Conectar
                            </button>
                        )}
                    </div>
                </section>

                {/* EN QUÉ SE FUE */}
                <section className={cn(card, "space-y-3")}>
                    <div className="flex items-center justify-between">
                        <h2 className="font-black">En qué se fue</h2>
                        <Link href="/dashboard/money" className="inline-flex items-center text-xs font-extrabold text-primary">
                            Ver todo <ChevronRight className="h-4 w-4" />
                        </Link>
                    </div>
                    {data.categories.length === 0 && (
                        <p className="text-sm text-muted-foreground font-semibold">Aún no hay gastos este mes.</p>
                    )}
                    {data.categories.slice(0, 4).map((category) => {
                        const ratio = category.limit ? category.spent / category.limit : null
                        return (
                            <div key={category.id || "none"} className="flex items-center gap-3">
                                <span
                                    className="h-10 w-10 rounded-2xl flex items-center justify-center text-white shrink-0"
                                    style={{ backgroundColor: category.color }}
                                >
                                    <CategoryIcon name={category.icon} className="h-5 w-5" />
                                </span>
                                <div className="flex-1 min-w-0">
                                    <div className="flex justify-between gap-2 text-sm font-bold">
                                        <span className="truncate">{category.name}</span>
                                        <span className="tabular-nums shrink-0">
                                            {money(category.spent)}
                                            {category.limit ? <span className="text-muted-foreground"> de {money(category.limit)}</span> : null}
                                        </span>
                                    </div>
                                    {ratio !== null && (
                                        <>
                                            <div className="h-1.5 rounded-full bg-muted mt-1.5 overflow-hidden" aria-hidden>
                                                <div
                                                    className={cn("h-full", ratio > 1 ? "bg-rose-500" : ratio >= 0.85 ? "bg-amber-500" : "bg-primary")}
                                                    style={{ width: `${Math.min(100, ratio * 100)}%` }}
                                                />
                                            </div>
                                            <p className="text-[11px] font-bold text-muted-foreground mt-0.5">
                                                {ratio > 1 ? "Te pasaste" : ratio >= 0.85 ? "Casi al límite" : "Vas bien"}
                                            </p>
                                        </>
                                    )}
                                </div>
                            </div>
                        )
                    })}
                </section>
            </div>

            <EmailImportReviewModal open={importOpen} onOpenChange={setImportOpen} />
        </div>
    )
}
