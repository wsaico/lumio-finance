"use client"

import { CardFace } from "@/components/accounts/card-face"
import { ScopeSwitch } from "@/components/business/scope-switch"
import { useScope } from "@/hooks/useScope"
import { useSettingsStore } from "@/hooks/useSettingsStore"
import { useEffect, useState } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import {
    Bell,
    CalendarClock,
    ChevronRight,
    Eye,
    EyeOff,
    Mail,
    Plus,
    Settings,
    ShieldCheck,
} from "lucide-react"
import type { Overview } from "@/lib/finance/overview"
import { CategoryIcon } from "@/components/icons/category-icon"
import { HelpButton } from "@/components/ui/help-button"
import { EmailImportReviewModal } from "@/components/dashboard/email-import-review-modal"
import { getCurrencySymbol } from "@/lib/currencies"
import { cn } from "@/lib/utils"

type HomeData = Overview & { firstName: string | null }

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"]
const monthName = (month: string) =>
    new Date(`${month}-15T12:00:00Z`).toLocaleDateString("es-PE", { month: "long", timeZone: "UTC" })

const card = "rounded-[1.75rem] bg-card border border-border/70 shadow-sm p-5"

export function HomeView() {
    // El ojo de Inicio es el mismo ajuste "Mostrar saldos y montos" de toda la app
    const isBalanceVisible = useSettingsStore((s) => s.isBalanceVisible)
    const setIsBalanceVisible = useSettingsStore((s) => s.setIsBalanceVisible)
    const numberFormat = useSettingsStore((s) => s.numberFormat)
    const hidden = !isBalanceVisible
    const setHidden = (next: (v: boolean) => boolean) => setIsBalanceVisible(!next(hidden))
    // Mismo formato numérico que el resto de la app ("de-DE" separa miles con punto)
    const locale = numberFormat.includes("1.234,56") ? "de-DE" : "en-US"
    const amountText = (value: number, decimals: number) =>
        value.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    const [importOpen, setImportOpen] = useState(false)

    const { scope } = useScope()
    // Los bloques elegidos en Ajustes › Editar página de inicio (igual que en la app)
    const widgets = useSettingsStore((s) => s.homeWidgets)

    const { data, isLoading, isError, refetch } = useQuery<HomeData>({
        // Prefijo "transactions": se refresca con cualquier cambio de movimientos
        queryKey: ["transactions", "overview", scope],
        queryFn: async () => {
            const res = await fetch(`/api/overview?scope=${scope}`)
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

    const cards = data.accounts.map((a) => ({
        id: a.id,
        name: a.name,
        accountType: a.type,
        currencyCode: a.currency,
        currentBalance: a.isCredit ? 0 : a.amount,
        usedBalance: a.isCredit ? a.amount : 0,
        creditLimit: a.creditLimit,
        lastFourDigits: a.lastFour,
        closingDay: a.closingDay,
        bankName: a.bankName,
        color: a.color,
    }))
    const cardMoney = (amount: number, code: string) =>
        hidden ? "••••" : `${getCurrencySymbol(code)} ${amountText(amount, 2)}`

    const symbol = getCurrencySymbol(data.currency)
    const money = (value: number, decimals = 0) =>
        hidden
            ? `${symbol} ••••`
            : `${value < 0 ? "-" : ""}${symbol} ${amountText(Math.abs(value), decimals)}`
    const barTotal = Math.max(data.income, data.spent + data.toPay, 1)
    const share = (value: number) => `${Math.max(0, (value / barTotal) * 100)}%`
    const chartMax = Math.max(1, ...data.history.flatMap((h) => [h.income, h.expense]))
    const pending = email?.pending?.length || 0
    const nextPayment = data.upcoming[0]
    const heroButton = "h-10 w-10 rounded-full bg-white text-primary flex items-center justify-center cursor-pointer shrink-0"

    return (
        <div className="space-y-4 pb-24 animate-in fade-in duration-300">
            {/* CUÁNTO QUEDA */}
            <section className="rounded-[2rem] bg-primary text-primary-foreground p-5 sm:p-7 shadow-lg shadow-primary/20 bg-[linear-gradient(135deg,var(--brand)_0%,var(--brand)_60%,var(--brand-orange,#FF5000)_100%)]">
                <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex flex-wrap items-center gap-3">
                        <p className="font-bold truncate">Hola{data.firstName ? `, ${data.firstName}` : ""}</p>
                        <ScopeSwitch />
                    </div>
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

                <div className="mt-4 flex h-2 rounded-full overflow-hidden bg-white/20" aria-hidden>
                    <div className="bg-brand-orange" style={{ width: share(data.spent) }} />
                    <div className="bg-[#FFC2A8]" style={{ width: share(data.toPay) }} />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 max-w-[640px]">
                    {[
                        ["Entró", data.income],
                        ["Gastado", data.spent],
                        ["Por pagar", data.toPay],
                    ].map(([label, value]) => (
                        <div key={label as string} className="rounded-2xl bg-white/15 px-3 py-2.5 min-w-0">
                            <p className="text-[11px] opacity-85">{label}</p>
                            <p className="text-base font-black tabular-nums truncate">{money(value as number)}</p>
                        </div>
                    ))}
                </div>
                {data.otherCurrencies.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-2">
                        {data.otherCurrencies.map((other) => {
                            const value = (amount: number) => `${getCurrencySymbol(other.code)} ${hidden ? "••••" : amountText(amount, 2)}`
                            return (
                                <li key={other.code} className="rounded-full bg-black/20 px-3.5 py-1.5 text-xs font-bold">
                                    {other.code}: tienes {value(other.inAccounts)} · gastaste {value(other.spent)}
                                </li>
                            )
                        })}
                    </ul>
                )}
                {data.currencyHint && (
                    <Link href="/dashboard/settings" className="mt-3 block rounded-2xl bg-white text-primary px-4 py-3 text-sm font-extrabold">
                        Tu moneda principal es {data.currency}, pero tus datos están en {data.currencyHint}. Cambiarla en Ajustes.
                    </Link>
                )}
            </section>

            {/* CUENTAS: tarjetas deslizables */}
            <section className="space-y-2">
                <div className="flex items-baseline justify-between px-1">
                    <h2 className="font-black">Tus cuentas</h2>
                    <p className="text-xs text-muted-foreground font-bold">Tienes {money(data.totalInAccounts, 2)}</p>
                </div>
                <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1">
                    {cards.map((account) => (
                        <Link
                            key={account.id}
                            href={`/dashboard/accounts/${account.id}`}
                            className="snap-start shrink-0 w-[82%] sm:w-[290px] h-[184px] relative rounded-3xl overflow-hidden text-white"
                        >
                            <CardFace account={account} allAccounts={cards} money={(amount, code) => cardMoney(amount, code)} />
                        </Link>
                    ))}
                    <Link
                        href="/dashboard/accounts"
                        className="snap-start shrink-0 w-[140px] h-[184px] rounded-3xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-2 text-sm font-extrabold text-muted-foreground hover:text-primary"
                    >
                        <Plus className="h-6 w-6" />
                        Añadir
                    </Link>
                </div>
            </section>

            <div className="grid gap-4 lg:grid-cols-2">
                {/* INGRESOS VS GASTOS */}
                {widgets.charts !== false && (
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
                )}

                {/* COLCHÓN */}
                {widgets.kpis !== false && (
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
                )}

                {/* ATENCIÓN */}
                {widgets.recentTx !== false && (pending > 0 || nextPayment) && (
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
                </section>
                )}

                {/* EN QUÉ SE FUE */}
                {widgets.budgets !== false && (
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
                )}
            </div>

            <EmailImportReviewModal open={importOpen} onOpenChange={setImportOpen} />
        </div>
    )
}
