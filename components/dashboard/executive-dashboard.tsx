"use client"

import React, { useState, useEffect, useMemo } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
    Zap,
    FileSpreadsheet,
    CheckCircle2,
    ChevronRight,
    ChevronDown,
    Sparkles,
    PiggyBank,
    Brain,
    BellRing,
    Tag,
    PieChart,
    Receipt,
    Mic,
    Send,
    Info,
    Mail,
    X,
    Loader2,
} from "lucide-react"
import { isSameDay, format } from "date-fns"
import { es } from "date-fns/locale"
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
    CleverBrandBanner,
    getDefaultPeriodRange,
    type PeriodRangeState,
    type ProfileScopeFilter,
} from "@/components/layout/clever-brand-banner"
import { EmailImportReviewModal } from "@/components/dashboard/email-import-review-modal"
import { CategoryIcon } from "@/components/icons/category-icon"
import { useUser } from "@/hooks/useUser"
import { useTransactions } from "@/hooks/useTransactions"
import { useCategories } from "@/hooks/useCategories"
import { useFormat } from "@/hooks/useFormat"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

export function ExecutiveDashboard() {
    const router = useRouter()
    const queryClient = useQueryClient()
    const { profile } = useUser()
    const { formatMoney } = useFormat()
    const { transactions, isLoading: txLoading } = useTransactions({})
    const { expense: expenseCategories } = useCategories()

    const [profileScope, setProfileScope] = useState<ProfileScopeFilter>("ALL")
    const [period, setPeriod] = useState<PeriodRangeState>(getDefaultPeriodRange)
    const [handsFreeModalOpen, setHandsFreeModalOpen] = useState(false)
    const [emailImportModalOpen, setEmailImportModalOpen] = useState(false)
    const [hideMigrationBanner, setHideMigrationBanner] = useState(false)
    const [expandAllActions, setExpandAllActions] = useState(false)
    const [expandedCard, setExpandedCard] = useState<string | null>(null)
    const [aiPrompt, setAiPrompt] = useState("")
    const [aiSending, setAiSending] = useState(false)
    const [aiListening, setAiListening] = useState(false)

    const startDashboardVoice = () => {
        if (typeof window === "undefined") return
        const SpeechRec =
            (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        if (!SpeechRec) {
            router.push("/dashboard/lumio-ai")
            return
        }
        try {
            const rec = new SpeechRec()
            rec.lang = "es-PE"
            rec.onstart = () => setAiListening(true)
            rec.onend = () => setAiListening(false)
            rec.onresult = (ev: any) => {
                const text = ev?.results?.[0]?.[0]?.transcript || ""
                if (text.trim()) setAiPrompt(text.trim())
            }
            rec.start()
        } catch {
            setAiListening(false)
        }
    }

    // Listen for custom event from onboarding to open email import modal
    useEffect(() => {
        const openImport = () => setEmailImportModalOpen(true)
        window.addEventListener("lumio:open-email-import-modal", openImport)
        return () => window.removeEventListener("lumio:open-email-import-modal", openImport)
    }, [])

    // Fetch pending email transactions & hands-free status
    const { data: emailSyncState } = useQuery({
        queryKey: ["email-sync-pending"],
        queryFn: async () => {
            const res = await fetch("/api/email-sync/scan")
            if (!res.ok) return { pending: [], handsFreeMode: false }
            return res.json()
        },
    })

    // Fetch memory rules count
    const { data: memoryData } = useQuery({
        queryKey: ["memory-rules"],
        queryFn: async () => {
            const res = await fetch("/api/memory")
            if (!res.ok) return { rules: [] }
            return res.json()
        },
    })

    // Fetch budgets
    const { data: budgets = [] } = useQuery({
        queryKey: ["budgets-dashboard"],
        queryFn: async () => {
            const res = await fetch("/api/budgets")
            if (!res.ok) return []
            const data = await res.json()
            return Array.isArray(data) ? data : []
        },
    })

    // Fetch reminders/subscriptions
    const { data: subsData } = useQuery({
        queryKey: ["subscriptions-and-scheduled"],
        queryFn: async () => {
            const res = await fetch("/api/subscriptions")
            if (!res.ok) return { items: [] }
            return res.json()
        },
    })

    const handsFreeActive = Boolean(emailSyncState?.handsFreeMode)
    const pendingList = Array.isArray(emailSyncState?.pending) ? emailSyncState.pending : []
    const rulesList = Array.isArray(memoryData?.rules) ? memoryData.rules : []
    const remindersList = Array.isArray(subsData?.items) ? subsData.items : []

    // Filter transactions by selected period & profile scope
    const periodTransactions = useMemo(() => {
        return (transactions || []).filter((t: any) => {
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
    }, [transactions, period, profileScope])

    const { penExpenses, usdExpenses, dailyAvgPen, sparkSeries, todayExpenses } = useMemo(() => {
        let pen = 0
        let usd = 0
        const dayMap = new Map<string, number>()
        const todayList: any[] = []
        const now = new Date()

        for (const t of periodTransactions) {
            const type = t.transactionType || t.transaction_type
            if (type !== "EXPENSE") continue
            const amt = Math.abs(Number(t.amount || 0))
            const cur = (t.currencyCode || t.currency_code || "PEN").toUpperCase()
            if (cur === "USD") usd += amt
            else pen += amt

            const dt = new Date(t.transactionDate || t.transaction_date || Date.now())
            const dayKey = format(dt, "dd/MM")
            if (cur !== "USD") {
                dayMap.set(dayKey, (dayMap.get(dayKey) || 0) + amt)
            }
            if (isSameDay(dt, now)) {
                todayList.push(t)
            }
        }

        const daysDiff = Math.max(
            1,
            Math.round((period.to.getTime() - period.from.getTime()) / 86400000) + 1
        )
        const avg = pen / daysDiff
        const series = Array.from(dayMap.entries())
            .slice(-10)
            .map(([day, value]) => ({ day, value }))

        return {
            penExpenses: pen,
            usdExpenses: usd,
            dailyAvgPen: avg,
            sparkSeries: series,
            todayExpenses: todayList,
        }
    }, [periodTransactions, period])

    const toggleHandsFree = async (nextState: boolean) => {
        try {
            const res = await fetch("/api/memory", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "toggle_hands_free",
                    enabled: nextState,
                }),
            })
            if (!res.ok) throw new Error("No se pudo actualizar")
            await queryClient.invalidateQueries({ queryKey: ["email-sync-pending"] })
            setHandsFreeModalOpen(false)
            toast.success(
                nextState ? "Modo Manos Libres activado ⚡" : "Modo Manos Libres desactivado"
            )
        } catch {
            toast.error("No se pudo actualizar el Modo Manos Libres")
        }
    }

    const handleQuickAiSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!aiPrompt.trim() || aiSending) return
        setAiSending(true)
        try {
            const res = await fetch("/api/ai/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: aiPrompt }),
            })
            const data = await res.json()
            if (data.actionType === "TX_CREATED" || data.actionType === "RULE_CREATED") {
                await queryClient.invalidateQueries()
                toast.success("Lumio AI ejecutó tu instrucción", {
                    description: data.reply.replace(/\*\*/g, "").slice(0, 140),
                })
                setAiPrompt("")
            } else {
                router.push(`/dashboard/lumio-ai?q=${encodeURIComponent(aiPrompt.trim())}`)
            }
        } catch {
            router.push(`/dashboard/lumio-ai?q=${encodeURIComponent(aiPrompt.trim())}`)
        } finally {
            setAiSending(false)
        }
    }

    const firstName = profile?.full_name?.split(" ")[0] || "Wilber"
    const totalBudgetLimit = budgets.reduce((s: number, b: any) => s + Number(b.amount || 0), 0)
    const budgetUsagePct =
        totalBudgetLimit > 0 ? Math.round((penExpenses / totalBudgetLimit) * 100) : 0

    if (txLoading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-64 w-full rounded-[2rem]" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <Skeleton className="h-20 rounded-3xl" />
                    <Skeleton className="h-20 rounded-3xl" />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <Skeleton className="h-72 rounded-3xl" />
                    <Skeleton className="h-72 rounded-3xl" />
                    <Skeleton className="h-72 rounded-3xl" />
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-4 animate-in fade-in duration-300">
            {/* 1. CLEVER BRAND HERO BANNER (Multi-Currency + Period Calendar + Sparkline) */}
            <CleverBrandBanner
                title={`¡Hola, ${firstName}!`}
                profileScope={profileScope}
                onProfileScopeChange={setProfileScope}
                period={period}
                onPeriodChange={setPeriod}
                penAmount={penExpenses}
                usdAmount={usdExpenses}
                dailyAvgPen={dailyAvgPen}
                sparklineSeries={sparkSeries}
            />

            {/* 2. AUTOMATION & MIGRATION BANNERS (Clever Screenshots 8, 17 & Mobile 3) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                {/* Hands-Free Toggle Banner */}
                <div
                    className={cn(
                        "rounded-3xl bg-card border border-border/70 px-5 py-4 flex items-center justify-between gap-4 shadow-xs",
                        hideMigrationBanner ? "lg:col-span-12" : "lg:col-span-6"
                    )}
                >
                    <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-1.5">
                            <Zap className="h-4 w-4 text-primary fill-primary" />
                            <span className="font-extrabold text-sm text-foreground">
                                {handsFreeActive ? "Manos libres activado" : "Activa manos libres"}
                            </span>
                            <button
                                type="button"
                                onClick={() => setHandsFreeModalOpen(true)}
                                className="text-muted-foreground hover:text-foreground cursor-pointer"
                                title="¿Cómo funciona el Modo Manos Libres?"
                            >
                                <Info className="h-3.5 w-3.5" />
                            </button>
                        </div>
                        <p className="text-xs text-muted-foreground truncate">
                            Lumio anota tus gastos de correo sin pedirte aprobación.
                        </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        <button
                            type="button"
                            onClick={() => setEmailImportModalOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 hover:bg-primary/15 text-primary text-xs font-extrabold transition-colors cursor-pointer"
                        >
                            <Mail className="h-3.5 w-3.5" />
                            <span>Revisar correos</span>
                        </button>
                        <Switch
                            checked={handsFreeActive}
                            onCheckedChange={(checked) => {
                                if (checked) setHandsFreeModalOpen(true)
                                else toggleHandsFree(false)
                            }}
                        />
                    </div>
                </div>

                {/* Migrate CSV/Excel or Scan Emails Banner */}
                {!hideMigrationBanner && (
                    <div className="lg:col-span-6 rounded-3xl bg-card border border-border/70 px-5 py-4 flex items-center justify-between gap-3 shadow-xs relative">
                        <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1.5">
                                <FileSpreadsheet className="h-4 w-4 text-primary shrink-0" />
                                <span className="font-extrabold text-sm text-foreground truncate">
                                    Migra tus gastos de otra app
                                </span>
                            </div>
                            <p className="text-xs text-muted-foreground truncate">
                                Sube un CSV o Excel o detecta tus correos y Lumio los categoriza por ti.
                            </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => setEmailImportModalOpen(true)}
                                className="px-4 py-2 rounded-full bg-primary text-primary-foreground font-extrabold text-xs hover:bg-primary/90 transition-colors shadow-xs cursor-pointer"
                            >
                                Importar &gt;
                            </button>
                            <button
                                type="button"
                                onClick={() => setHideMigrationBanner(true)}
                                className="h-6 w-6 rounded-full bg-muted/70 hover:bg-muted flex items-center justify-center text-muted-foreground cursor-pointer"
                                aria-label="Cerrar aviso"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* 3. THREE-COLUMN DYNAMIC WORKSPACE (Actividad de hoy | Lumio AI | Tu Lumio en acción) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* COLUMN 1: Actividad de hoy */}
                <div className="lg:col-span-4 space-y-2.5">
                    <h2 className="text-base font-black text-foreground px-1">Actividad de hoy</h2>
                    <div className="rounded-3xl bg-card border border-border/70 p-4 sm:p-5 space-y-4 shadow-xs">
                        {/* Pending Approval Status Bar */}
                        {pendingList.length > 0 ? (
                            <Link
                                href="/dashboard/pending"
                                className="flex items-center justify-between gap-2 rounded-2xl bg-primary/10 border border-primary/20 px-3.5 py-2.5 text-xs font-extrabold text-primary hover:bg-primary/15 transition-colors"
                            >
                                <span className="flex items-center gap-2">
                                    <Mail className="h-4 w-4" />
                                    Tienes {pendingList.length} gastos de correo por aprobar
                                </span>
                                <ChevronRight className="h-4 w-4" />
                            </Link>
                        ) : (
                            <div className="flex items-center gap-2 rounded-2xl bg-muted/45 px-3.5 py-2.5 text-xs font-semibold text-muted-foreground">
                                <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                                <span>Estás al día. No tienes gastos por aprobar.</span>
                            </div>
                        )}

                        {/* Today's Recorded Expenses */}
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                                <h3 className="text-xs font-extrabold text-foreground">
                                    Gastos anotados hoy{" "}
                                    {todayExpenses.length > 0 && (
                                        <span className="text-muted-foreground font-semibold">
                                            · {todayExpenses.length}
                                        </span>
                                    )}
                                </h3>
                            </div>

                            {todayExpenses.length === 0 ? (
                                <div className="rounded-2xl bg-muted/40 px-3.5 py-3 text-xs text-muted-foreground">
                                    Lumio todavía no ha anotado gastos hoy.
                                </div>
                            ) : (
                                <div className="divide-y divide-border/50">
                                    {todayExpenses.slice(0, 4).map((tx: any) => {
                                        const cat = tx.category || {}
                                        const timeStr = format(
                                            new Date(tx.transactionDate || tx.transaction_date),
                                            "h:mm a",
                                            { locale: es }
                                        )
                                        return (
                                            <div
                                                key={tx.id}
                                                className="py-2.5 flex items-center justify-between gap-3"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div
                                                        className="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
                                                        style={{
                                                            backgroundColor: `${cat.color || "#F43F5E"}18`,
                                                            color: cat.color || "#F43F5E",
                                                        }}
                                                    >
                                                        <CategoryIcon
                                                            name={cat.icon || "heart-handshake"}
                                                            className="h-5 w-5"
                                                        />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-extrabold text-foreground truncate">
                                                            {tx.description || "Movimiento"}
                                                        </p>
                                                        <p className="text-xs text-muted-foreground truncate">
                                                            {cat.name || "General"}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="text-right shrink-0">
                                                    <p className="text-sm font-black tabular-nums text-foreground">
                                                        {formatMoney(
                                                            tx.amount,
                                                            tx.currencyCode || tx.currency_code
                                                        )}
                                                    </p>
                                                    <p className="text-[11px] text-muted-foreground">
                                                        {timeStr}
                                                    </p>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="pt-1 border-t border-border/50 flex justify-end">
                            <Link
                                href="/dashboard/transactions"
                                className="inline-flex items-center gap-1 text-xs font-extrabold text-primary hover:underline"
                            >
                                <span>Ver todos los movimientos</span>
                                <ChevronRight className="h-3.5 w-3.5" />
                            </Link>
                        </div>
                    </div>
                </div>

                {/* COLUMN 2: Lumio AI Interactive Hub (Clever Screenshots 8 & Mobile 2) */}
                <div className="lg:col-span-4 space-y-2.5">
                    <h2 className="text-base font-black text-foreground px-1">Lumio AI</h2>
                    <div className="rounded-3xl bg-card border border-border/70 p-4 sm:p-5 space-y-4 shadow-xs">
                        <div className="flex items-start gap-3">
                            <div className="h-10 w-10 rounded-full bg-primary/14 text-primary flex items-center justify-center shrink-0 mt-0.5">
                                <Sparkles className="h-5 w-5" />
                            </div>
                            <div className="flex-1 rounded-2xl bg-primary/10 border border-primary/15 p-3.5 space-y-1">
                                <p className="text-sm font-extrabold text-foreground">
                                    ¿En qué te ayudo hoy?
                                </p>
                                <p className="text-xs text-muted-foreground leading-relaxed">
                                    Pregúntame qué hace cada herramienta o pídeme que cree algo por ti.
                                </p>
                            </div>
                        </div>

                        {/* 6 Action Chips (2 columns like Clever Mobile & Web) */}
                        <div className="grid grid-cols-2 gap-2">
                            <Link
                                href="/dashboard/budgets"
                                className="flex items-center gap-2 px-3 py-2 rounded-full border border-border/80 bg-card hover:border-primary/40 hover:bg-primary/5 text-xs font-bold text-foreground transition-colors"
                            >
                                <PiggyBank className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                                <span className="truncate">Crear presupuesto</span>
                            </Link>

                            <Link
                                href="/dashboard/memory"
                                className="flex items-center gap-2 px-3 py-2 rounded-full border border-border/80 bg-card hover:border-primary/40 hover:bg-primary/5 text-xs font-bold text-foreground transition-colors"
                            >
                                <Brain className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                                <span className="truncate">Añadir memoria</span>
                            </Link>

                            <Link
                                href="/dashboard/subscriptions"
                                className="flex items-center gap-2 px-3 py-2 rounded-full border border-border/80 bg-card hover:border-primary/40 hover:bg-primary/5 text-xs font-bold text-foreground transition-colors"
                            >
                                <BellRing className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                <span className="truncate">Crear recordatorio</span>
                            </Link>

                            <Link
                                href="/dashboard/settings/categories"
                                className="flex items-center gap-2 px-3 py-2 rounded-full border border-border/80 bg-card hover:border-primary/40 hover:bg-primary/5 text-xs font-bold text-foreground transition-colors"
                            >
                                <Tag className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                <span className="truncate">Organizar categorías</span>
                            </Link>

                            <Link
                                href="/dashboard/money"
                                className="flex items-center gap-2 px-3 py-2 rounded-full border border-border/80 bg-card hover:border-primary/40 hover:bg-primary/5 text-xs font-bold text-foreground transition-colors"
                            >
                                <PieChart className="h-3.5 w-3.5 text-purple-500 shrink-0" />
                                <span className="truncate">Analizar mis gastos</span>
                            </Link>

                            <Link
                                href="/dashboard/lumio-ai?q=Quiero%20registrar%20un%20gasto"
                                className="flex items-center gap-2 px-3 py-2 rounded-full border border-border/80 bg-card hover:border-primary/40 hover:bg-primary/5 text-xs font-bold text-foreground transition-colors"
                            >
                                <Receipt className="h-3.5 w-3.5 text-primary shrink-0" />
                                <span className="truncate">Registrar un gasto</span>
                            </Link>
                        </div>

                        {/* Direct AI Chat Input + Mic Button */}
                        <form onSubmit={handleQuickAiSubmit} className="flex items-center gap-2 pt-1">
                            <Input
                                value={aiPrompt}
                                onChange={(e) => setAiPrompt(e.target.value)}
                                placeholder="Cuéntame qué quieres hacer..."
                                className="h-11 rounded-full bg-muted/40 border-border/70 text-xs px-4"
                            />
                            <button
                                type={aiPrompt.trim() ? "submit" : "button"}
                                onClick={!aiPrompt.trim() ? startDashboardVoice : undefined}
                                disabled={aiSending}
                                className={cn(
                                    "h-11 w-11 rounded-full flex items-center justify-center shrink-0 shadow-md transition-transform cursor-pointer",
                                    aiListening
                                        ? "bg-rose-500 text-white animate-pulse shadow-rose-500/35"
                                        : "bg-primary text-primary-foreground shadow-primary/25 hover:scale-105"
                                )}
                                title={aiPrompt.trim() ? "Enviar a Lumio AI" : "Dictar por voz"}
                            >
                                {aiSending ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : aiPrompt.trim() ? (
                                    <Send className="h-4 w-4" />
                                ) : (
                                    <Mic className="h-4.5 w-4.5" />
                                )}
                            </button>
                        </form>
                    </div>
                </div>

                {/* COLUMN 3: Tu Lumio en acción (Presupuestos, Memoria, Recordatorios, Categorías) */}
                <div className="lg:col-span-4 space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                        <h2 className="text-base font-black text-foreground">Tu Lumio en acción</h2>
                        <button
                            type="button"
                            onClick={() => setExpandAllActions((v) => !v)}
                            className="text-xs font-extrabold text-primary hover:underline cursor-pointer"
                        >
                            {expandAllActions ? "Contraer todo" : "Desplegar todo"}
                        </button>
                    </div>

                    <div className="space-y-3">
                        {[
                            {
                                id: "budgets",
                                title: "Presupuestos",
                                subtitle: "Controla tus gastos por categoría",
                                status:
                                    totalBudgetLimit > 0
                                        ? `${budgetUsagePct}% usado`
                                        : "Sin presupuesto",
                                icon: PiggyBank,
                                iconBg: "bg-rose-500/12 text-rose-500",
                                href: "/dashboard/budgets",
                                actionLabel: "Ir a Presupuestos",
                            },
                            {
                                id: "memory",
                                title: "Memoria",
                                subtitle: "Lumio aprende cómo organizas tus gastos",
                                status: `${rulesList.length} ${rulesList.length === 1 ? "regla" : "reglas"}`,
                                icon: Brain,
                                iconBg: "bg-sky-500/12 text-sky-500",
                                href: "/dashboard/memory",
                                actionLabel: "Gestionar reglas de Memoria",
                            },
                            {
                                id: "reminders",
                                title: "Recordatorios",
                                subtitle: "Tus pagos y fechas importantes",
                                status:
                                    remindersList.length > 0
                                        ? `${remindersList.length} ${remindersList.length === 1 ? "activo" : "activos"}`
                                        : "Sin recordatorios",
                                icon: BellRing,
                                iconBg: "bg-amber-500/12 text-amber-600",
                                href: "/dashboard/subscriptions",
                                actionLabel: "Ver recordatorios de pago",
                            },
                            {
                                id: "categories",
                                title: "Categorías",
                                subtitle: "Organiza y entiende mejor tus gastos",
                                status: `${(expenseCategories || []).length || 25} activas`,
                                icon: Tag,
                                iconBg: "bg-emerald-500/12 text-emerald-600",
                                href: "/dashboard/settings/categories",
                                actionLabel: "Configurar categorías",
                            },
                        ].map((card) => {
                            const Icon = card.icon
                            const isOpen = expandAllActions || expandedCard === card.id
                            return (
                                <div
                                    key={card.id}
                                    className="rounded-3xl bg-card border border-border/70 p-4 shadow-xs transition-all"
                                >
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setExpandedCard(
                                                expandedCard === card.id ? null : card.id
                                            )
                                        }
                                        className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div
                                                className={cn(
                                                    "h-10 w-10 rounded-2xl flex items-center justify-center shrink-0",
                                                    card.iconBg
                                                )}
                                            >
                                                <Icon className="h-5 w-5" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-extrabold text-foreground truncate">
                                                    {card.title}
                                                </p>
                                                <p className="text-xs text-muted-foreground truncate">
                                                    {card.subtitle}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0 text-xs font-bold text-muted-foreground">
                                            <span>{card.status}</span>
                                            <ChevronDown
                                                className={cn(
                                                    "h-4 w-4 transition-transform",
                                                    isOpen && "rotate-180"
                                                )}
                                            />
                                        </div>
                                    </button>

                                    {isOpen && (
                                        <div className="mt-3 pt-3 border-t border-border/50 flex items-center justify-between text-xs">
                                            <span className="text-muted-foreground">
                                                Sincronizado con tus correos y movimientos
                                            </span>
                                            <Link
                                                href={card.href}
                                                className="font-extrabold text-primary hover:underline"
                                            >
                                                {card.actionLabel} →
                                            </Link>
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                </div>
            </div>

            {/* MODAL: Activar Modo Manos Libres (Clever Screenshot 17) */}
            <Dialog open={handsFreeModalOpen} onOpenChange={setHandsFreeModalOpen}>
                <DialogContent className="sm:max-w-[440px] rounded-[2rem] p-6 space-y-4">
                    <div className="h-11 w-11 rounded-2xl bg-primary/14 text-primary flex items-center justify-center">
                        <Zap className="h-5 w-5 fill-primary" />
                    </div>
                    <div className="space-y-1.5">
                        <DialogTitle className="text-xl font-black text-foreground">
                            Activar Modo Manos Libres
                        </DialogTitle>
                        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                            Con el Modo Manos Libres, Lumio deja de pedirte confirmación por cada gasto: los registra solos y a las{" "}
                            <strong className="text-foreground">9:00 p. m. (hora local)</strong> te manda el resumen del día.
                        </p>
                    </div>

                    <div className="rounded-2xl bg-amber-500/12 border border-amber-500/25 p-3.5 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                        💡 <strong>Consejo:</strong> crea tus reglas en{" "}
                        <Link href="/dashboard/memory" className="underline font-bold">
                            Memoria
                        </Link>{" "}
                        antes de activarlo para que las categorías salgan bien desde el inicio.
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-1">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setHandsFreeModalOpen(false)}
                            className="rounded-full font-bold text-xs px-5"
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            onClick={() => toggleHandsFree(true)}
                            className="rounded-full font-extrabold text-xs px-5 gap-1.5 bg-primary text-primary-foreground"
                        >
                            <Zap className="h-3.5 w-3.5 fill-current" />
                            Activar
                        </Button>
                    </div>
                    <p className="text-[11px] text-center text-muted-foreground">
                        Puedes desactivarlo cuando quieras.
                    </p>
                </DialogContent>
            </Dialog>

            {/* MODAL: Importar Transacciones Detectadas en Correo (Clever Screenshot 16) */}
            <EmailImportReviewModal
                open={emailImportModalOpen}
                onOpenChange={setEmailImportModalOpen}
            />
        </div>
    )
}
