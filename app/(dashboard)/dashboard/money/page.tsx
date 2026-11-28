"use client"

import React, { useState, useMemo } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import {
    Crown,
    Medal,
    Plus,
    ArrowRight,
    Target,
    Wallet,
    Eye,
} from "lucide-react"
import { addDays, format, isSameDay } from "date-fns"
import { es } from "date-fns/locale"
import { ResponsiveContainer, PieChart, Pie, Cell } from "recharts"
import {
    CleverBrandBanner,
    getDefaultPeriodRange,
    type PeriodRangeState,
    type ProfileScopeFilter,
} from "@/components/layout/clever-brand-banner"
import { CategoryIcon } from "@/components/icons/category-icon"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useTransactions } from "@/hooks/useTransactions"
import { useAccounts } from "@/hooks/useAccounts"
import { useFormat } from "@/hooks/useFormat"
import { cn } from "@/lib/utils"

export default function CleverMoneyPage() {
    const { formatMoney } = useFormat()
    const { transactions, isLoading } = useTransactions({})
    const { accounts } = useAccounts()

    const [profileScope, setProfileScope] = useState<ProfileScopeFilter>("ALL")
    const [period, setPeriod] = useState<PeriodRangeState>(getDefaultPeriodRange)
    const [flowMode, setFlowMode] = useState<"EXPENSE" | "INCOME">("EXPENSE")
    const [merchantTab, setMerchantTab] = useState<"TOP_AMOUNT" | "MOST_FREQUENT">("TOP_AMOUNT")

    const { data: budgets = [] } = useQuery({
        queryKey: ["budgets-money"],
        queryFn: async () => {
            const res = await fetch("/api/budgets")
            if (!res.ok) return []
            const data = await res.json()
            return Array.isArray(data) ? data : []
        },
    })

    const { data: subsData } = useQuery({
        queryKey: ["subscriptions-and-scheduled"],
        queryFn: async () => {
            const res = await fetch("/api/subscriptions")
            if (!res.ok) return { items: [] }
            return res.json()
        },
    })

    const filteredTxs = useMemo(() => {
        return (transactions || []).filter((t: any) => {
            const type = t.transactionType || t.transaction_type
            if (type !== flowMode) return false

            const d = new Date(t.transactionDate || t.transaction_date || Date.now())
            const inDate = d >= period.from && d <= new Date(period.to.getTime() + 86399999)
            if (!inDate) return false

            if (profileScope !== "ALL") {
                const tags: string[] = Array.isArray(t.tags) ? t.tags : []
                const metaScope = t.metadata?.profileScope
                if (profileScope === "BUSINESS") {
                    return metaScope === "BUSINESS" || tags.includes("Empresa")
                }
                if (profileScope === "PERSONAL") {
                    return metaScope !== "BUSINESS" && !tags.includes("Empresa")
                }
            }
            return true
        })
    }, [transactions, flowMode, period, profileScope])

    const {
        penTotal,
        usdTotal,
        dailyAvgPen,
        categoriesBreakdown,
        merchantsRanking,
    } = useMemo(() => {
        let pen = 0
        let usd = 0
        const catMap = new Map<
            string,
            { name: string; color: string; icon: string; amount: number; count: number }
        >()
        const vendorMap = new Map<
            string,
            { name: string; color: string; icon: string; amount: number; count: number }
        >()

        for (const t of filteredTxs) {
            const amt = Math.abs(Number(t.amount || 0))
            const cur = (t.currencyCode || t.currency_code || "PEN").toUpperCase()
            if (cur === "USD") {
                usd += amt
            } else {
                pen += amt
            }

            const cat = t.category || {}
            const catName = cat.name || "Apoyo a terceros"
            const catColor = cat.color || "#F43F5E"
            const catIcon = cat.icon || "heart-handshake"

            const prevCat = catMap.get(catName) || {
                name: catName,
                color: catColor,
                icon: catIcon,
                amount: 0,
                count: 0,
            }
            prevCat.amount += amt
            prevCat.count += 1
            catMap.set(catName, prevCat)

            const vendorName = (t.description || "Comercio").trim()
            const prevVendor = vendorMap.get(vendorName) || {
                name: vendorName,
                color: catColor,
                icon: catIcon,
                amount: 0,
                count: 0,
            }
            prevVendor.amount += amt
            prevVendor.count += 1
            vendorMap.set(vendorName, prevVendor)
        }

        const totalForPct = Math.max(1, pen + usd)
        const cats = Array.from(catMap.values())
            .sort((a, b) => b.amount - a.amount)
            .map((c) => ({
                ...c,
                pct: Math.max(1, Math.round((c.amount / totalForPct) * 100)),
            }))

        const vendors = Array.from(vendorMap.values())
            .sort((a, b) =>
                merchantTab === "TOP_AMOUNT" ? b.amount - a.amount : b.count - a.count
            )
            .map((v) => ({
                ...v,
                pct: Math.max(1, Math.round((v.amount / totalForPct) * 100)),
            }))

        const daysDiff = Math.max(
            1,
            Math.round((period.to.getTime() - period.from.getTime()) / 86400000) + 1
        )

        return {
            penTotal: pen,
            usdTotal: usd,
            dailyAvgPen: pen / daysDiff,
            categoriesBreakdown: cats,
            merchantsRanking: vendors,
        }
    }, [filteredTxs, period, merchantTab])

    const totalBudgetLimit = useMemo(
        () => budgets.reduce((sum: number, b: any) => sum + Number(b.amount || 0), 0),
        [budgets]
    )

    const next7Days = useMemo(() => {
        const now = new Date()
        return Array.from({ length: 7 }, (_, i) => addDays(now, i))
    }, [])

    const scheduledItems: any[] = Array.isArray(subsData?.items) ? subsData.items : []
    const top3Merchants = merchantsRanking.slice(0, 3)
    const restMerchants = merchantsRanking.slice(3, 6)

    if (isLoading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-64 rounded-[2rem]" />
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <Skeleton className="h-80 rounded-3xl" />
                    <Skeleton className="h-80 rounded-3xl" />
                    <Skeleton className="h-80 rounded-3xl" />
                </div>
            </div>
        )
    }

    const budgetExceeded = totalBudgetLimit > 0 && penTotal > totalBudgetLimit
    const budgetDiff = Math.abs(penTotal - totalBudgetLimit)
    const budgetPct = totalBudgetLimit > 0 ? Math.round((penTotal / totalBudgetLimit) * 100) : 0

    return (
        <div className="space-y-5 animate-in fade-in duration-300">
            {/* HERO BANNER */}
            <CleverBrandBanner
                title="Mi dinero"
                backHref="/dashboard"
                profileScope={profileScope}
                onProfileScopeChange={setProfileScope}
                period={period}
                onPeriodChange={setPeriod}
                flowMode={flowMode}
                onFlowModeChange={setFlowMode}
                penAmount={penTotal}
                usdAmount={usdTotal}
                dailyAvgPen={dailyAvgPen}
            />

            {/* 3-COLUMN ANALYTICS GRID (Clever Screenshots 10, 28 & Mobile 4, 5) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* LEFT COLUMN: Tu presupuesto mensual + Pagos mensuales */}
                <div className="lg:col-span-4 space-y-5">
                    {/* Card 1: Tu presupuesto mensual / ¿Cuánto quieres gastar al mes? */}
                    <div className="rounded-3xl bg-card border border-border/70 p-5 space-y-4 shadow-xs">
                        {totalBudgetLimit > 0 ? (
                            <>
                                <div className="flex items-start justify-between">
                                    <div>
                                        <h2 className="text-base font-black text-foreground">
                                            Tu presupuesto mensual
                                        </h2>
                                        <p className="text-xs text-muted-foreground">
                                            Lo que decidiste gastar este mes
                                        </p>
                                    </div>
                                    <Link
                                        href="/dashboard/budgets"
                                        className="text-xs font-extrabold text-primary hover:underline"
                                    >
                                        Ajustar
                                    </Link>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="rounded-2xl bg-muted/40 p-3">
                                        <p className="text-xs text-muted-foreground font-medium">
                                            Gastaste
                                        </p>
                                        <p className="text-lg font-black text-foreground tabular-nums mt-0.5">
                                            {formatMoney(penTotal, "PEN")}
                                        </p>
                                    </div>
                                    <div
                                        className={cn(
                                            "rounded-2xl p-3",
                                            budgetExceeded
                                                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                                : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                        )}
                                    >
                                        <p className="text-xs font-medium opacity-85">
                                            {budgetExceeded ? "Te pasaste por" : "Te queda"}
                                        </p>
                                        <p className="text-lg font-black tabular-nums mt-0.5">
                                            {formatMoney(budgetDiff, "PEN")}
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                                        <div
                                            className={cn(
                                                "h-full rounded-full transition-all duration-500",
                                                budgetExceeded ? "bg-rose-500" : "bg-primary"
                                            )}
                                            style={{ width: `${Math.min(100, budgetPct)}%` }}
                                        />
                                    </div>
                                    <p className="text-xs text-muted-foreground font-semibold tabular-nums">
                                        {budgetPct}% de {formatMoney(totalBudgetLimit, "PEN")}
                                    </p>
                                </div>

                                <div className="flex items-center justify-between text-xs pt-1">
                                    <span className="text-muted-foreground">
                                        ¿Quieres darle más contexto a Lumio?
                                    </span>
                                    <Link
                                        href="/dashboard/transactions/new?type=INCOME"
                                        className="font-extrabold text-primary hover:underline"
                                    >
                                        + Ingresos
                                    </Link>
                                </div>

                                <Button
                                    asChild
                                    variant="outline"
                                    className="w-full h-10 rounded-full font-bold text-xs"
                                >
                                    <Link href="/dashboard/budgets">
                                        Ver presupuesto por categoría
                                    </Link>
                                </Button>
                            </>
                        ) : (
                            <>
                                <div>
                                    <h2 className="text-base font-black text-foreground">
                                        ¿Cuánto quieres gastar al mes?
                                    </h2>
                                    <p className="text-xs text-muted-foreground">
                                        Lumio ya detecta tus gastos; dale una referencia
                                    </p>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="rounded-2xl bg-muted/30 border border-border/60 p-3.5 flex flex-col justify-between space-y-3">
                                        <div className="space-y-1.5">
                                            <span className="h-8 w-8 rounded-xl bg-primary/12 text-primary flex items-center justify-center">
                                                <Target className="h-4 w-4" />
                                            </span>
                                            <p className="font-extrabold text-xs text-foreground">
                                                Definir mi límite
                                            </p>
                                            <p className="text-[11px] text-muted-foreground leading-snug">
                                                Sin decir cuánto ganas. Te diremos cuánto te queda.
                                            </p>
                                        </div>
                                        <Button
                                            asChild
                                            size="sm"
                                            className="w-full rounded-full font-extrabold text-[11px] h-8"
                                        >
                                            <Link href="/dashboard/budgets">Crear presupuesto</Link>
                                        </Button>
                                    </div>

                                    <div className="rounded-2xl bg-muted/30 border border-border/60 p-3.5 flex flex-col justify-between space-y-3">
                                        <div className="space-y-1.5">
                                            <span className="h-8 w-8 rounded-xl bg-primary/12 text-primary flex items-center justify-center">
                                                <Wallet className="h-4 w-4" />
                                            </span>
                                            <p className="font-extrabold text-xs text-foreground">
                                                Registrar ingresos
                                            </p>
                                            <p className="text-[11px] text-muted-foreground leading-snug">
                                                Tu sueldo u otros ingresos. Serán tu presupuesto.
                                            </p>
                                        </div>
                                        <Button
                                            asChild
                                            size="sm"
                                            variant="secondary"
                                            className="w-full rounded-full font-extrabold text-[11px] h-8 bg-primary/12 text-primary hover:bg-primary/20"
                                        >
                                            <Link href="/dashboard/transactions/new?type=INCOME">
                                                Añadir ingresos
                                            </Link>
                                        </Button>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Card 2: Pagos mensuales (Próximos 7 días) */}
                    <div className="rounded-3xl bg-card border border-border/70 p-5 space-y-4 shadow-xs">
                        <div>
                            <h2 className="text-base font-black text-foreground">Pagos mensuales</h2>
                            <p className="text-xs text-muted-foreground capitalize">
                                Cargos recurrentes de {format(period.from, "MMMM", { locale: es })}
                            </p>
                        </div>

                        <div className="rounded-2xl bg-muted/40 p-3 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                                <span className="text-muted-foreground">
                                    Pagado <strong className="text-foreground">S/ 0.00</strong> de S/{" "}
                                    {scheduledItems
                                        .reduce((s, i) => s + Number(i.amount || 0), 0)
                                        .toFixed(2)}
                                </span>
                                <span className="text-rose-600 font-bold">
                                    Queda S/{" "}
                                    {scheduledItems
                                        .reduce((s, i) => s + Number(i.amount || 0), 0)
                                        .toFixed(2)}
                                </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-muted" />
                        </div>

                        <div className="space-y-2">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                PRÓXIMOS 7 DÍAS
                            </p>
                            <div className="grid grid-cols-7 gap-1.5 text-center">
                                {next7Days.map((d, idx) => (
                                    <div
                                        key={d.toISOString()}
                                        className={cn(
                                            "py-2 rounded-2xl flex flex-col items-center justify-center text-xs",
                                            idx === 0
                                                ? "bg-primary/14 text-primary font-black"
                                                : "bg-muted/35 text-muted-foreground font-semibold"
                                        )}
                                    >
                                        <span className="text-[10px] capitalize">
                                            {format(d, "EEEEEE", { locale: es })}
                                        </span>
                                        <span className="text-sm font-black text-foreground mt-0.5">
                                            {format(d, "d")}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {scheduledItems.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-border p-4 text-center space-y-1">
                                <p className="text-xs font-extrabold text-foreground">
                                    Aún no tienes pagos mensuales
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                    Tus suscripciones y cobros fijos aparecerán aquí, con su día de pago.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {scheduledItems.slice(0, 3).map((item) => (
                                    <div
                                        key={item.id}
                                        className="flex items-center justify-between p-2.5 rounded-2xl bg-muted/35 text-xs"
                                    >
                                        <span className="font-bold text-foreground truncate">
                                            {item.title}
                                        </span>
                                        <span className="font-black tabular-nums">
                                            {formatMoney(item.amount, item.currencyCode)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}

                        <Button
                            asChild
                            className="w-full h-11 rounded-full font-extrabold text-xs bg-primary text-primary-foreground"
                        >
                            <Link href="/dashboard/subscriptions">
                                <Plus className="h-4 w-4 mr-1.5" />
                                Añadir pago mensual
                            </Link>
                        </Button>
                    </div>
                </div>

                {/* CENTER COLUMN: ¿A dónde se va tu dinero? (Concentric Ring + Category Progress List) */}
                <div className="lg:col-span-4 rounded-3xl bg-card border border-border/70 p-5 space-y-5 shadow-xs">
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-black text-foreground">
                            ¿A dónde se va tu dinero?{" "}
                            {categoriesBreakdown.length > 0 && (
                                <span className="text-xs font-semibold text-muted-foreground">
                                    · {categoriesBreakdown.length} con gastos
                                </span>
                            )}
                        </h2>
                    </div>

                    {categoriesBreakdown.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-border p-8 text-center space-y-1.5">
                            <p className="text-sm font-extrabold text-foreground">
                                Aún no hay gastos por categoría
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Cuando registres movimientos o vincules tu correo, verás aquí en qué se va tu dinero.
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Concentric Ring Chart + Summary Legend */}
                            <div className="flex items-center gap-4">
                                <div className="h-36 w-36 shrink-0 relative">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie
                                                data={categoriesBreakdown.slice(0, 4)}
                                                dataKey="amount"
                                                nameKey="name"
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={44}
                                                outerRadius={62}
                                                paddingAngle={3}
                                                cornerRadius={8}
                                            >
                                                {categoriesBreakdown.slice(0, 4).map((entry) => (
                                                    <Cell key={entry.name} fill={entry.color} />
                                                ))}
                                            </Pie>
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>

                                <div className="min-w-0 flex-1 space-y-2">
                                    <div>
                                        <p className="text-xs text-muted-foreground">Total</p>
                                        <p className="text-xl font-black tabular-nums text-foreground">
                                            {formatMoney(penTotal, "PEN")}
                                        </p>
                                    </div>
                                    <div className="space-y-1">
                                        {categoriesBreakdown.slice(0, 3).map((cat) => (
                                            <div
                                                key={cat.name}
                                                className="flex items-center justify-between text-xs gap-2"
                                            >
                                                <span className="flex items-center gap-1.5 truncate font-semibold text-foreground">
                                                    <span
                                                        className="h-2.5 w-2.5 rounded-full shrink-0"
                                                        style={{ backgroundColor: cat.color }}
                                                    />
                                                    <span className="truncate">{cat.name}</span>
                                                </span>
                                                <span className="text-muted-foreground font-bold tabular-nums shrink-0">
                                                    {cat.pct}%
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Category Progress Bars List */}
                            <div className="space-y-4 pt-2 border-t border-border/50">
                                {categoriesBreakdown.map((cat) => (
                                    <div key={cat.name} className="flex items-center gap-3">
                                        <div
                                            className="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
                                            style={{
                                                backgroundColor: `${cat.color}18`,
                                                color: cat.color,
                                            }}
                                        >
                                            <CategoryIcon name={cat.icon} className="h-5 w-5" />
                                        </div>
                                        <div className="flex-1 min-w-0 space-y-1.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs sm:text-sm font-extrabold text-foreground truncate flex items-center gap-1.5">
                                                    {cat.name}
                                                    <Eye className="h-3.5 w-3.5 text-muted-foreground/60" />
                                                </span>
                                                <span className="text-sm font-black tabular-nums text-foreground shrink-0">
                                                    {formatMoney(cat.amount, "PEN")}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                                                    <div
                                                        className="h-full rounded-full"
                                                        style={{
                                                            width: `${Math.min(100, cat.pct)}%`,
                                                            backgroundColor: cat.color,
                                                        }}
                                                    />
                                                </div>
                                                <span className="text-[11px] text-muted-foreground font-semibold shrink-0 tabular-nums">
                                                    {cat.pct}% · {cat.count}{" "}
                                                    {cat.count === 1 ? "movimiento" : "movimientos"}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </div>

                {/* RIGHT COLUMN: Tus comercios (Podium 1°, 2°, 3° with Crown) + Tarjetas y cuentas */}
                <div className="lg:col-span-4 space-y-5">
                    {/* Card 1: Tus comercios */}
                    <div className="rounded-3xl bg-card border border-border/70 p-5 space-y-4 shadow-xs">
                        <div>
                            <h2 className="text-base font-black text-foreground">Tus comercios</h2>
                            <p className="text-xs text-muted-foreground">Donde más dinero dejas</p>
                        </div>

                        {/* Segmented Tabs: Dónde gasto más | Más frecuentes */}
                        <div className="grid grid-cols-2 bg-muted/50 p-1 rounded-full border border-border/60">
                            <button
                                type="button"
                                onClick={() => setMerchantTab("TOP_AMOUNT")}
                                className={cn(
                                    "py-1.5 px-3 rounded-full text-xs font-extrabold transition-all cursor-pointer",
                                    merchantTab === "TOP_AMOUNT"
                                        ? "bg-card text-foreground shadow-xs"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                Dónde gasto más
                            </button>
                            <button
                                type="button"
                                onClick={() => setMerchantTab("MOST_FREQUENT")}
                                className={cn(
                                    "py-1.5 px-3 rounded-full text-xs font-extrabold transition-all cursor-pointer",
                                    merchantTab === "MOST_FREQUENT"
                                        ? "bg-card text-foreground shadow-xs"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                Más frecuentes
                            </button>
                        </div>

                        {top3Merchants.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-border p-8 text-center space-y-1">
                                <p className="text-sm font-extrabold text-foreground">
                                    Aún no hay comercios
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    En cuanto Lumio registre gastos con un comercio identificado, aparecerán aquí.
                                </p>
                            </div>
                        ) : (
                            <>
                                {/* Clever 3-Merchant Podium (2nd | 1st with Crown | 3rd) */}
                                <div className="grid grid-cols-3 gap-2.5 items-end pt-3">
                                    {/* 2nd Place */}
                                    <div className="flex flex-col items-center text-center space-y-1.5">
                                        {top3Merchants[1] ? (
                                            <>
                                                <div
                                                    className="h-11 w-11 rounded-full flex items-center justify-center"
                                                    style={{
                                                        backgroundColor: `${top3Merchants[1].color}18`,
                                                        color: top3Merchants[1].color,
                                                    }}
                                                >
                                                    <CategoryIcon
                                                        name={top3Merchants[1].icon}
                                                        className="h-5 w-5"
                                                    />
                                                </div>
                                                <p className="text-xs font-extrabold text-foreground truncate w-full">
                                                    {top3Merchants[1].name}
                                                </p>
                                                <p className="text-xs font-black tabular-nums">
                                                    {formatMoney(top3Merchants[1].amount, "PEN")}
                                                </p>
                                                <p className="text-[10px] text-muted-foreground">
                                                    {top3Merchants[1].count}{" "}
                                                    {top3Merchants[1].count === 1
                                                        ? "compra"
                                                        : "compras"}
                                                </p>
                                                <div className="w-full h-12 rounded-t-2xl bg-primary/14 text-primary flex items-center justify-center gap-1 font-black text-xs">
                                                    <Medal className="h-3.5 w-3.5" />
                                                    <span>2.°</span>
                                                </div>
                                            </>
                                        ) : (
                                            <div className="w-full h-12 rounded-t-2xl bg-muted/40" />
                                        )}
                                    </div>

                                    {/* 1st Place (Center with Crown) */}
                                    <div className="flex flex-col items-center text-center space-y-1.5">
                                        {top3Merchants[0] && (
                                            <>
                                                <Crown className="h-5 w-5 text-amber-400 fill-amber-400 -mb-1" />
                                                <div
                                                    className="h-13 w-13 rounded-full flex items-center justify-center shadow-xs"
                                                    style={{
                                                        backgroundColor: `${top3Merchants[0].color}18`,
                                                        color: top3Merchants[0].color,
                                                    }}
                                                >
                                                    <CategoryIcon
                                                        name={top3Merchants[0].icon}
                                                        className="h-6 w-6"
                                                    />
                                                </div>
                                                <p className="text-xs font-extrabold text-foreground truncate w-full">
                                                    {top3Merchants[0].name}
                                                </p>
                                                <p className="text-xs font-black tabular-nums">
                                                    {formatMoney(top3Merchants[0].amount, "PEN")}
                                                </p>
                                                <p className="text-[10px] text-muted-foreground">
                                                    {top3Merchants[0].count}{" "}
                                                    {top3Merchants[0].count === 1
                                                        ? "compra"
                                                        : "compras"}
                                                </p>
                                                <div className="w-full h-16 rounded-t-2xl bg-primary text-primary-foreground flex items-center justify-center gap-1 font-black text-sm shadow-md shadow-primary/20">
                                                    <Medal className="h-4 w-4" />
                                                    <span>1.°</span>
                                                </div>
                                            </>
                                        )}
                                    </div>

                                    {/* 3rd Place */}
                                    <div className="flex flex-col items-center text-center space-y-1.5">
                                        {top3Merchants[2] ? (
                                            <>
                                                <div
                                                    className="h-11 w-11 rounded-full flex items-center justify-center"
                                                    style={{
                                                        backgroundColor: `${top3Merchants[2].color}18`,
                                                        color: top3Merchants[2].color,
                                                    }}
                                                >
                                                    <CategoryIcon
                                                        name={top3Merchants[2].icon}
                                                        className="h-5 w-5"
                                                    />
                                                </div>
                                                <p className="text-xs font-extrabold text-foreground truncate w-full">
                                                    {top3Merchants[2].name}
                                                </p>
                                                <p className="text-xs font-black tabular-nums">
                                                    {formatMoney(top3Merchants[2].amount, "PEN")}
                                                </p>
                                                <p className="text-[10px] text-muted-foreground">
                                                    {top3Merchants[2].count}{" "}
                                                    {top3Merchants[2].count === 1
                                                        ? "compra"
                                                        : "compras"}
                                                </p>
                                                <div className="w-full h-10 rounded-t-2xl bg-primary/14 text-primary flex items-center justify-center gap-1 font-black text-xs">
                                                    <Medal className="h-3.5 w-3.5" />
                                                    <span>3.°</span>
                                                </div>
                                            </>
                                        ) : (
                                            <div className="w-full h-10 rounded-t-2xl bg-muted/40" />
                                        )}
                                    </div>
                                </div>

                                {/* 4th & 5th Merchants List */}
                                {restMerchants.length > 0 && (
                                    <div className="divide-y divide-border/50 pt-2 border-t border-border/50">
                                        {restMerchants.map((m, idx) => (
                                            <div
                                                key={m.name}
                                                className="py-2.5 flex items-center justify-between gap-3"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <span className="text-xs font-bold text-muted-foreground w-4">
                                                        {idx + 4}
                                                    </span>
                                                    <div
                                                        className="h-9 w-9 rounded-full flex items-center justify-center shrink-0"
                                                        style={{
                                                            backgroundColor: `${m.color}18`,
                                                            color: m.color,
                                                        }}
                                                    >
                                                        <CategoryIcon
                                                            name={m.icon}
                                                            className="h-4.5 w-4.5"
                                                        />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-extrabold text-foreground truncate">
                                                            {m.name}
                                                        </p>
                                                        <p className="text-[11px] text-muted-foreground">
                                                            {m.count}{" "}
                                                            {m.count === 1 ? "compra" : "compras"}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="text-right shrink-0">
                                                    <p className="text-xs font-black tabular-nums text-foreground">
                                                        {formatMoney(m.amount, "PEN")}
                                                    </p>
                                                    <p className="text-[10px] text-muted-foreground">
                                                        {m.pct}% del total
                                                    </p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {/* Card 2: Tarjetas y cuentas */}
                    <div className="rounded-3xl bg-card border border-border/70 p-5 space-y-4 shadow-xs">
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-base font-black text-foreground">
                                    Tarjetas y cuentas
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    De dónde sale tu dinero
                                </p>
                            </div>
                            <Link
                                href="/dashboard/accounts"
                                className="h-8 w-8 rounded-full bg-muted/60 hover:bg-muted flex items-center justify-center text-foreground"
                            >
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                        </div>

                        {accounts.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-border p-6 text-center space-y-3">
                                <div>
                                    <p className="text-xs font-extrabold text-foreground">
                                        Sin movimientos por tarjeta en este periodo
                                    </p>
                                    <p className="text-[11px] text-muted-foreground mt-0.5">
                                        Registra tus tarjetas para que Lumio separe tu dinero por cuenta.
                                    </p>
                                </div>
                                <Button
                                    asChild
                                    size="sm"
                                    className="rounded-full font-extrabold text-xs px-4"
                                >
                                    <Link href="/dashboard/accounts">+ Registrar tarjeta</Link>
                                </Button>
                            </div>
                        ) : (
                            <div className="space-y-2.5">
                                {accounts.slice(0, 4).map((acc) => (
                                    <Link
                                        key={acc.id}
                                        href="/dashboard/accounts"
                                        className="flex items-center justify-between p-3 rounded-2xl bg-muted/35 hover:bg-muted/60 transition-colors"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span
                                                className="h-3 w-3 rounded-full shrink-0"
                                                style={{ backgroundColor: acc.color || "#7C3AED" }}
                                            />
                                            <span className="text-xs font-extrabold text-foreground truncate">
                                                {acc.name}
                                            </span>
                                        </div>
                                        <span className="text-xs font-black tabular-nums text-foreground">
                                            {formatMoney(acc.currentBalance, acc.currencyCode)}
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}
