"use client"

import React, { useState, useMemo } from "react"
import Link from "next/link"
import {
    Calendar as CalendarIcon,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    User,
    Building2,
    Users,
    ArrowUpRight,
    Plus,
    Settings,
    HelpCircle,
    ArrowLeft,
    TrendingDown,
    TrendingUp,
    Search,
    Eye,
    EyeOff,
    Crown,
    LogOut,
    HandCoins,
    Target,
    FileSpreadsheet,
    Brain,
    Inbox,
    BellRing,
    Tag,
    PieChart,
} from "lucide-react"
import { useQueryClient } from "@tanstack/react-query"
import { CommandSearch } from "@/components/layout/command-search"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { useSettingsStore } from "@/hooks/useSettingsStore"
import { createClient } from "@/lib/supabase/client"
import { performSafeSignOut } from "@/lib/auth-cleanup"
import {
    format,
    startOfMonth,
    endOfMonth,
    subMonths,
    subDays,
    eachDayOfInterval,
    isSameMonth,
    isSameDay,
    isWithinInterval,
    addMonths,
    startOfWeek,
    endOfWeek,
} from "date-fns"
import { es } from "date-fns/locale"
import { ResponsiveContainer, AreaChart, Area } from "recharts"
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { NotificationsPopover } from "@/components/layout/notifications-popover"
import { cn } from "@/lib/utils"

export type ProfileScopeFilter = "ALL" | "PERSONAL" | "BUSINESS"
export type PeriodPreset = "TODAY" | "YESTERDAY" | "LAST_7" | "THIS_MONTH" | "LAST_MONTH" | "CUSTOM"

export interface PeriodRangeState {
    preset: PeriodPreset
    label: string
    from: Date
    to: Date
}

export function getDefaultPeriodRange(): PeriodRangeState {
    const now = new Date()
    return {
        preset: "THIS_MONTH",
        label: "Este mes",
        from: startOfMonth(now),
        to: endOfMonth(now),
    }
}

interface CleverBrandBannerProps {
    /** La pantalla ya tiene su propio buscador */
    hideSearch?: boolean
    title: string
    subtitle?: string
    backHref?: string
    profileScope?: ProfileScopeFilter
    onProfileScopeChange?: (scope: ProfileScopeFilter) => void
    period?: PeriodRangeState
    onPeriodChange?: (period: PeriodRangeState) => void
    flowMode?: "EXPENSE" | "INCOME"
    onFlowModeChange?: (mode: "EXPENSE" | "INCOME") => void
    penAmount?: number
    usdAmount?: number
    eurAmount?: number
    showCurrencyCards?: boolean
    deltaPct?: number
    dailyAvgPen?: number
    sparklineSeries?: { day: string; value: number }[]
    rightExtra?: React.ReactNode
    children?: React.ReactNode
}

function splitDecimals(amount: number) {
    const abs = Math.abs(Number(amount || 0))
    const formatted = abs.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })
    const [whole, dec] = formatted.split(".")
    return { whole, dec: dec || "00" }
}

export function CleverBrandBanner({
    hideSearch,
    title,
    subtitle,
    backHref,
    profileScope = "ALL",
    onProfileScopeChange,
    period: externalPeriod,
    onPeriodChange,
    flowMode,
    onFlowModeChange,
    penAmount = 0,
    usdAmount = 0,
    eurAmount = 0,
    showCurrencyCards = true,
    deltaPct = -12.4,
    dailyAvgPen = 0,
    sparklineSeries,
    rightExtra,
    children,
}: CleverBrandBannerProps) {
    const [internalPeriod, setInternalPeriod] = useState<PeriodRangeState>(getDefaultPeriodRange)
    const activePeriod = externalPeriod || internalPeriod
    const setPeriod = (next: PeriodRangeState) => {
        setInternalPeriod(next)
        onPeriodChange?.(next)
    }

    const [calendarMonth, setCalendarMonth] = useState<Date>(() => activePeriod.from || new Date())
    const [periodOpen, setPeriodOpen] = useState(false)
    const [eurEnabled, setEurEnabled] = useState(false)
    const [activeSlide, setActiveSlide] = useState(0)
    const { isBalanceVisible, setIsBalanceVisible } = useSettingsStore()
    const queryClient = useQueryClient()

    const handleLogout = async () => {
        await performSafeSignOut(createClient(), queryClient)
    }

    const applyPreset = (preset: PeriodPreset) => {
        const now = new Date()
        if (preset === "TODAY") {
            setPeriod({ preset, label: "Hoy", from: now, to: now })
        } else if (preset === "YESTERDAY") {
            const y = subDays(now, 1)
            setPeriod({ preset, label: "Ayer", from: y, to: y })
        } else if (preset === "LAST_7") {
            setPeriod({ preset, label: "Últimos 7 días", from: subDays(now, 6), to: now })
        } else if (preset === "THIS_MONTH") {
            setPeriod({
                preset,
                label: "Este mes",
                from: startOfMonth(now),
                to: endOfMonth(now),
            })
        } else if (preset === "LAST_MONTH") {
            const prev = subMonths(now, 1)
            setPeriod({
                preset,
                label: "Mes pasado",
                from: startOfMonth(prev),
                to: endOfMonth(prev),
            })
        }
        setPeriodOpen(false)
    }

    const calendarDays = useMemo(() => {
        const start = startOfWeek(startOfMonth(calendarMonth), { weekStartsOn: 1 })
        const end = endOfWeek(endOfMonth(calendarMonth), { weekStartsOn: 1 })
        return eachDayOfInterval({ start, end })
    }, [calendarMonth])

    const handleDayClick = (day: Date) => {
        if (
            activePeriod.preset !== "CUSTOM" ||
            (activePeriod.from && activePeriod.to && !isSameDay(activePeriod.from, activePeriod.to))
        ) {
            setPeriod({
                preset: "CUSTOM",
                label: format(day, "dd/MM", { locale: es }),
                from: day,
                to: day,
            })
        } else {
            const start = day < activePeriod.from ? day : activePeriod.from
            const end = day < activePeriod.from ? activePeriod.from : day
            setPeriod({
                preset: "CUSTOM",
                label: `${format(start, "dd/MM")} - ${format(end, "dd/MM")}`,
                from: start,
                to: end,
            })
            setPeriodOpen(false)
        }
    }

    const periodRangeText = `${format(activePeriod.from, "dd/MM")} – ${format(activePeriod.to, "dd/MM")} (${activePeriod.label})`
    const penParts = splitDecimals(penAmount)
    const usdParts = splitDecimals(usdAmount)
    const eurParts = splitDecimals(eurAmount)

    const sparkData = useMemo(() => {
        if (sparklineSeries && sparklineSeries.length > 1) return sparklineSeries
        return [
            { day: "1", value: 12 },
            { day: "5", value: 18 },
            { day: "9", value: 10 },
            { day: "13", value: 14 },
            { day: "17", value: Math.max(25, penAmount * 0.45) },
            { day: "21", value: 15 },
            { day: "24", value: Math.max(20, penAmount * 0.32) },
            { day: "27", value: 14 },
        ]
    }, [sparklineSeries, penAmount])

    const profileLabel =
        profileScope === "PERSONAL"
            ? "Personal"
            : profileScope === "BUSINESS"
              ? "Empresa"
              : "Perfil"

    return (
        <section className="rounded-[2rem] bg-primary text-primary-foreground p-5 sm:p-6 lg:p-7 shadow-lg shadow-primary/15 space-y-5 relative overflow-hidden">
            {/* TOP ROW: Title + Action Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    {backHref && (
                        <Link
                            href={backHref}
                            className="h-9 w-9 rounded-full bg-white/16 hover:bg-white/25 flex items-center justify-center transition-colors shrink-0"
                            aria-label="Volver"
                        >
                            <ArrowLeft className="h-4.5 w-4.5 text-white" />
                        </Link>
                    )}
                    <div className="min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white truncate">
                            {title}
                        </h1>
                        {subtitle && (
                            <p className="text-xs sm:text-sm text-white/80 font-medium mt-0.5 truncate">
                                {subtitle}
                            </p>
                        )}
                    </div>
                </div>

                {/* Desktop & Mobile Controls Row */}
                <div className="flex flex-wrap items-center gap-2">
                    {/* Profile Selector Pill (Personal / Empresa) */}
                    {onProfileScopeChange && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button
                                    type="button"
                                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white text-foreground font-bold text-xs shadow-xs hover:bg-white/90 transition-colors cursor-pointer"
                                >
                                    {profileScope === "BUSINESS" ? (
                                        <Building2 className="h-3.5 w-3.5 text-primary" />
                                    ) : profileScope === "PERSONAL" ? (
                                        <User className="h-3.5 w-3.5 text-primary" />
                                    ) : (
                                        <Users className="h-3.5 w-3.5 text-primary" />
                                    )}
                                    <span>{profileLabel}</span>
                                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="rounded-2xl p-1.5 w-44">
                                <DropdownMenuItem
                                    onClick={() => onProfileScopeChange("ALL")}
                                    className="rounded-xl font-bold text-xs gap-2 cursor-pointer"
                                >
                                    <Users className="h-3.5 w-3.5" />
                                    Todos los perfiles
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => onProfileScopeChange("PERSONAL")}
                                    className="rounded-xl font-bold text-xs gap-2 cursor-pointer"
                                >
                                    <User className="h-3.5 w-3.5" />
                                    Personal
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => onProfileScopeChange("BUSINESS")}
                                    className="rounded-xl font-bold text-xs gap-2 cursor-pointer"
                                >
                                    <Building2 className="h-3.5 w-3.5" />
                                    Empresa
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}

                    {/* Period Selector Popover with Interactive Calendar (Clever Screenshot 7) */}
                    {onPeriodChange && (
                        <Popover open={periodOpen} onOpenChange={setPeriodOpen}>
                            <PopoverTrigger asChild>
                                <button
                                    type="button"
                                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white text-foreground font-bold text-xs shadow-xs hover:bg-white/90 transition-colors cursor-pointer"
                                >
                                    <CalendarIcon className="h-3.5 w-3.5 text-primary" />
                                    <span>Periodo</span>
                                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                                </button>
                            </PopoverTrigger>
                            <PopoverContent
                                align="end"
                                className="w-[310px] p-3.5 rounded-3xl border border-border/70 shadow-2xl space-y-3 bg-card"
                            >
                                {/* Preset Grid */}
                                <div className="grid grid-cols-2 gap-1.5">
                                    {(
                                        [
                                            { id: "TODAY", label: "Hoy" },
                                            { id: "YESTERDAY", label: "Ayer" },
                                            { id: "LAST_7", label: "Últimos 7 días" },
                                            { id: "THIS_MONTH", label: "Este mes" },
                                        ] as const
                                    ).map((p) => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => applyPreset(p.id)}
                                            className={cn(
                                                "py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer",
                                                activePeriod.preset === p.id
                                                    ? "bg-primary/15 text-primary font-extrabold"
                                                    : "bg-muted/50 text-foreground hover:bg-muted"
                                            )}
                                        >
                                            {p.label}
                                        </button>
                                    ))}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => applyPreset("LAST_MONTH")}
                                    className={cn(
                                        "w-full py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer",
                                        activePeriod.preset === "LAST_MONTH"
                                            ? "bg-primary/15 text-primary font-extrabold"
                                            : "bg-muted/50 text-foreground hover:bg-muted"
                                    )}
                                >
                                    Mes pasado
                                </button>

                                {/* Calendar Header */}
                                <div className="pt-1 flex items-center justify-between px-1">
                                    <span className="text-xs font-extrabold capitalize text-foreground">
                                        {format(calendarMonth, "MMMM 'de' yyyy", { locale: es })}
                                    </span>
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCalendarMonth((m) => subMonths(m, 1))
                                            }
                                            className="h-7 w-7 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground"
                                        >
                                            <ChevronLeft className="h-4 w-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCalendarMonth((m) => addMonths(m, 1))
                                            }
                                            className="h-7 w-7 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground"
                                        >
                                            <ChevronRight className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>

                                {/* Days Grid */}
                                <div className="grid grid-cols-7 gap-1 text-center">
                                    {["Lu", "Ma", "Mi", "Ju", "Vi", "Sa", "Do"].map((d) => (
                                        <span
                                            key={d}
                                            className="text-[10px] font-bold text-muted-foreground py-0.5"
                                        >
                                            {d}
                                        </span>
                                    ))}
                                    {calendarDays.map((day) => {
                                        const inMonth = isSameMonth(day, calendarMonth)
                                        const isStart = isSameDay(day, activePeriod.from)
                                        const isEnd = isSameDay(day, activePeriod.to)
                                        const inRange =
                                            day >= activePeriod.from && day <= activePeriod.to

                                        return (
                                            <button
                                                key={day.toISOString()}
                                                type="button"
                                                onClick={() => handleDayClick(day)}
                                                className={cn(
                                                    "h-8 w-8 mx-auto rounded-full text-xs font-bold flex items-center justify-center transition-all cursor-pointer",
                                                    !inMonth && "text-muted-foreground/35",
                                                    inMonth &&
                                                        !inRange &&
                                                        "text-foreground hover:bg-muted",
                                                    inRange &&
                                                        !isStart &&
                                                        !isEnd &&
                                                        "bg-primary/15 text-primary",
                                                    (isStart || isEnd) &&
                                                        "bg-primary text-primary-foreground font-black shadow-xs"
                                                )}
                                            >
                                                {format(day, "d")}
                                            </button>
                                        )
                                    })}
                                </div>

                                <p className="text-[11px] text-center text-muted-foreground pt-1">
                                    Toca una fecha para elegir un rango
                                </p>
                            </PopoverContent>
                        </Popover>
                    )}

                    {/* Flow Mode Selector (Egresos / Ingresos for Mi Dinero) */}
                    {flowMode && onFlowModeChange && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button
                                    type="button"
                                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white text-foreground font-bold text-xs shadow-xs hover:bg-white/90 transition-colors cursor-pointer"
                                >
                                    {flowMode === "EXPENSE" ? (
                                        <ArrowUpRight className="h-3.5 w-3.5 text-primary" />
                                    ) : (
                                        <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                                    )}
                                    <span>{flowMode === "EXPENSE" ? "Egresos" : "Ingresos"}</span>
                                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="rounded-2xl p-1.5 w-40">
                                <DropdownMenuItem
                                    onClick={() => onFlowModeChange("EXPENSE")}
                                    className="rounded-xl font-bold text-xs gap-2 cursor-pointer"
                                >
                                    <TrendingDown className="h-3.5 w-3.5 text-rose-500" />
                                    Egresos
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => onFlowModeChange("INCOME")}
                                    className="rounded-xl font-bold text-xs gap-2 cursor-pointer"
                                >
                                    <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                                    Ingresos
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}

                    {rightExtra}

                    {/* Global Quick Search (⌘K) */}
                    {!hideSearch && <CommandSearch>
                        <button
                            type="button"
                            className="h-9 w-9 rounded-full bg-white text-foreground hover:bg-white/90 flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                            title="Buscar (⌘K)"
                        >
                            <Search className="h-4 w-4" />
                        </button>
                    </CommandSearch>}

                    {/* Hide / Show Balances Toggle */}
                    <button
                        type="button"
                        onClick={() => setIsBalanceVisible(!isBalanceVisible)}
                        className="h-9 w-9 rounded-full bg-white text-foreground hover:bg-white/90 flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                        title={isBalanceVisible ? "Ocultar montos" : "Mostrar montos"}
                    >
                        {isBalanceVisible ? (
                            <Eye className="h-4 w-4" />
                        ) : (
                            <EyeOff className="h-4 w-4 text-primary" />
                        )}
                    </button>

                    {/* Theme Toggle */}
                    <div className="hidden sm:flex bg-white text-foreground rounded-full h-9 w-9 items-center justify-center shadow-xs">
                        <ThemeToggle />
                    </div>

                    <div className="bg-white text-foreground rounded-full h-9 w-9 flex items-center justify-center shadow-xs">
                        <NotificationsPopover />
                    </div>

                    {/* Account / All Modules / Logout Menu (Desktop & Mobile) */}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button
                                type="button"
                                className="h-9 w-9 rounded-full bg-white text-foreground hover:bg-white/90 flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                                title="Cuenta, módulos y ajustes"
                            >
                                <Settings className="h-4 w-4" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 rounded-2xl p-2 shadow-xl">
                            <DropdownMenuItem asChild className="rounded-xl font-bold text-xs gap-2 cursor-pointer">
                                <Link href="/dashboard/pending">
                                    <Inbox className="h-3.5 w-3.5 text-primary" />
                                    Por aprobar
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild className="rounded-xl font-bold text-xs gap-2 cursor-pointer">
                                <Link href="/dashboard/budgets">
                                    <PieChart className="h-3.5 w-3.5 text-primary" />
                                    Presupuestos
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild className="rounded-xl font-bold text-xs gap-2 cursor-pointer">
                                <Link href="/dashboard/settings/categories">
                                    <Tag className="h-3.5 w-3.5 text-primary" />
                                    Categorías
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild className="rounded-xl font-bold text-xs gap-2 cursor-pointer">
                                <Link href="/dashboard/subscriptions">
                                    <BellRing className="h-3.5 w-3.5 text-primary" />
                                    Recordatorios
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild className="rounded-xl font-bold text-xs gap-2 cursor-pointer">
                                <Link href="/dashboard/memory">
                                    <Brain className="h-3.5 w-3.5 text-primary" />
                                    Memoria (Reglas)
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild className="rounded-xl font-bold text-xs gap-2 cursor-pointer">
                                <Link href="/dashboard/loans">
                                    <HandCoins className="h-3.5 w-3.5 text-primary" />
                                    Préstamos
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild className="rounded-xl font-bold text-xs gap-2 cursor-pointer">
                                <Link href="/dashboard/savings-goals">
                                    <Target className="h-3.5 w-3.5 text-primary" />
                                    Metas de ahorro
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild className="rounded-xl font-bold text-xs gap-2 cursor-pointer">
                                <Link href="/dashboard/reports">
                                    <FileSpreadsheet className="h-3.5 w-3.5 text-primary" />
                                    Reportes
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild className="rounded-xl font-bold text-xs gap-2 cursor-pointer">
                                <Link href="/dashboard/billing">
                                    <Crown className="h-3.5 w-3.5 text-amber-500" />
                                    Suscripción
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild className="rounded-xl font-bold text-xs gap-2 cursor-pointer">
                                <Link href="/dashboard/settings">
                                    <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                                    Ajustes
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onClick={handleLogout}
                                className="rounded-xl font-bold text-xs gap-2 text-rose-600 focus:text-rose-600 cursor-pointer"
                            >
                                <LogOut className="h-3.5 w-3.5" />
                                Cerrar sesión
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            {/* CURRENCY CARDS (Clever Multi-Currency Strip with Mobile Swipe & Sparkline) */}
            {showCurrencyCards && (
                <div className="space-y-2.5">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                        {/* Card 1: Soles (PEN) */}
                        <div
                            onClick={() => setActiveSlide(0)}
                            className="md:col-span-5 rounded-3xl bg-white/12 border border-white/20 p-4 sm:p-5 flex flex-col justify-between backdrop-blur-md relative overflow-hidden"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="text-sm font-bold text-white">
                                        {flowMode === "INCOME"
                                            ? "Ingresos del periodo"
                                            : "Gastos del periodo"}
                                    </p>
                                    <p className="text-[11px] text-white/75 font-medium mt-0.5 flex items-center gap-1">
                                        <CalendarIcon className="h-3 w-3" />
                                        {periodRangeText}
                                    </p>
                                </div>
                                <Link
                                    href="/dashboard/money"
                                    className="h-8 w-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white transition-colors shrink-0"
                                    title="Ver detalle en Mi dinero"
                                >
                                    <ArrowUpRight className="h-4 w-4" />
                                </Link>
                            </div>

                            <div className="mt-3">
                                <p className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums text-white leading-none">
                                    {isBalanceVisible ? (
                                        <>
                                            S/ {penParts.whole}
                                            <span className="text-white/55">.{penParts.dec}</span>
                                        </>
                                    ) : (
                                        "S/ ••••••"
                                    )}
                                </p>

                                <div className="flex items-center gap-2 mt-2.5">
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/90 text-primary text-[11px] font-extrabold tabular-nums">
                                        {deltaPct <= 0 ? "↘" : "↗"} {Math.abs(deltaPct).toFixed(1)}%
                                    </span>
                                    <span className="text-[11px] text-white/80 font-medium">
                                        frente al periodo anterior
                                    </span>
                                </div>

                                <div className="flex items-center justify-between text-xs text-white/85 font-semibold mt-2">
                                    <span>Promedio diario</span>
                                    <span className="font-extrabold tabular-nums text-white">
                                        S/ {dailyAvgPen.toFixed(2)}
                                    </span>
                                </div>
                            </div>

                            {/* Bottom Curve Sparkline (Clever Mobile & Web Card Style) */}
                            <div className="h-10 w-full mt-2 -mb-1">
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={sparkData}>
                                        <defs>
                                            <linearGradient
                                                id="cleverHeroSpark"
                                                x1="0"
                                                y1="0"
                                                x2="0"
                                                y2="1"
                                            >
                                                <stop
                                                    offset="5%"
                                                    stopColor="#FFFFFF"
                                                    stopOpacity={0.35}
                                                />
                                                <stop
                                                    offset="95%"
                                                    stopColor="#FFFFFF"
                                                    stopOpacity={0.0}
                                                />
                                            </linearGradient>
                                        </defs>
                                        <Area
                                            type="monotone"
                                            dataKey="value"
                                            stroke="#FFFFFF"
                                            strokeWidth={2}
                                            fill="url(#cleverHeroSpark)"
                                        />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        {/* Card 2: Dólares (USD) */}
                        <div
                            onClick={() => setActiveSlide(1)}
                            className="md:col-span-5 rounded-3xl bg-white/12 border border-white/20 p-4 sm:p-5 flex flex-col justify-between backdrop-blur-md"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="text-sm font-bold text-white">
                                        {flowMode === "INCOME"
                                            ? "Ingresos en dólares"
                                            : "Gastos en dólares"}
                                    </p>
                                    <p className="text-[11px] text-white/75 font-medium mt-0.5 flex items-center gap-1">
                                        <CalendarIcon className="h-3 w-3" />
                                        {periodRangeText}
                                    </p>
                                </div>
                                <Link
                                    href="/dashboard/transactions"
                                    className="h-8 w-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white transition-colors shrink-0"
                                >
                                    <ArrowUpRight className="h-4 w-4" />
                                </Link>
                            </div>

                            <div className="mt-3">
                                <p className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums text-white leading-none">
                                    {isBalanceVisible ? (
                                        <>
                                            USD {usdParts.whole}
                                            <span className="text-white/55">.{usdParts.dec}</span>
                                        </>
                                    ) : (
                                        "USD ••••••"
                                    )}
                                </p>
                                <p className="text-[11px] text-white/75 font-medium mt-2">
                                    Movimientos detectados en USD en tus tarjetas y cuentas
                                </p>
                            </div>

                            <div className="h-10 flex items-end">
                                <div className="w-full border-b border-dashed border-white/30 pb-1 flex justify-between text-[11px] text-white/75">
                                    <span>Tipo de cambio referencial</span>
                                    <span className="font-bold text-white">S/ 3.75</span>
                                </div>
                            </div>
                        </div>

                        {/* Card 3: Habilitar moneda / Euros */}
                        <div className="md:col-span-2">
                            {eurEnabled ? (
                                <div className="h-full rounded-3xl bg-white/12 border border-white/20 p-4 flex flex-col justify-between">
                                    <div>
                                        <p className="text-xs font-bold text-white">Euros (EUR)</p>
                                        <p className="text-2xl font-black tabular-nums text-white mt-2">
                                            € {eurParts.whole}
                                            <span className="text-white/55">.{eurParts.dec}</span>
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setEurEnabled(false)}
                                        className="text-[11px] text-white/75 hover:text-white underline text-left cursor-pointer"
                                    >
                                        Ocultar EUR
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setEurEnabled(true)}
                                    className="w-full h-full min-h-[120px] rounded-3xl border-2 border-dashed border-white/35 hover:border-white/60 hover:bg-white/10 transition-all flex flex-col items-center justify-center gap-2 p-4 cursor-pointer"
                                >
                                    <span className="h-10 w-10 rounded-full bg-white/20 flex items-center justify-center text-white">
                                        <Plus className="h-5 w-5" />
                                    </span>
                                    <span className="text-xs font-extrabold text-white">
                                        Habilitar moneda
                                    </span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Mobile Carousel Dots Indicator */}
                    <div className="flex md:hidden items-center justify-center gap-1.5 pt-1">
                        {[0, 1, 2].map((idx) => (
                            <span
                                key={idx}
                                className={cn(
                                    "h-1.5 rounded-full transition-all",
                                    activeSlide === idx ? "w-5 bg-white" : "w-1.5 bg-white/40"
                                )}
                            />
                        ))}
                    </div>
                </div>
            )}

            {children}
        </section>
    )
}
