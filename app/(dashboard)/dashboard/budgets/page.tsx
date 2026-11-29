"use client"

import { CategoryBadge } from "@/components/transactions/category-field"
import { useExchangeRates } from "@/hooks/useExchangeRates"
import { rateWarning } from "@/lib/finance/rate-status"
import { useScope } from "@/hooks/useScope"
import { ScopeSwitch } from "@/components/business/scope-switch"
import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { Plus, Trash2 } from "lucide-react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { BudgetWizard, type BudgetPreset } from "@/components/budgets/budget-wizard"
import { dailyAllowance, targetOf } from "@/lib/budget-wizard"
import { Skeleton } from "@/components/ui/skeleton"
import { NotificationsPopover } from "@/components/layout/notifications-popover"
import { useAccounts } from "@/hooks/useAccounts"
import { useCategories } from "@/hooks/useCategories"
import { useFormat } from "@/hooks/useFormat"
import { ModuleHelp } from "@/components/layout/module-help"
import { useEnabledCurrencies } from "@/hooks/useEnabledCurrencies"
import { EnableCurrencyDialog } from "@/components/currency/enable-currency-dialog"
import { toast } from "sonner"
import { Progress } from "@/components/ui/progress"
import { useSettingsStore } from "@/hooks/useSettingsStore"
import { budgetText } from "@/lib/settings-catalog"


export default function CleverBudgetsPage() {
    const { formatMoney } = useFormat()
    // Ajustes › Transacciones › Cifra de los presupuestos (igual que en la app)
    const budgetTotalType = useSettingsStore((s) => s.budgetTotalType)
    const { accounts } = useAccounts()
    const { expense: expenseCategories } = useCategories()

    const { base, enabled } = useEnabledCurrencies()
    const [currencyDialog, setCurrencyDialog] = useState(false)
    const { rates } = useExchangeRates()

    const { scope } = useScope()
    const [allBudgets, setBudgets] = useState<any[]>([])
    const budgets = allBudgets.filter((b) => (b.profileScope || "PERSONAL") === scope)
    const [isLoading, setIsLoading] = useState(true)

    // El asistente crea (con o sin algo preelegido) y también edita
    const [wizard, setWizard] = useState<{ budget?: any; preset?: BudgetPreset } | null>(null)

    const fetchBudgets = useCallback(async () => {
        try {
            const now = new Date()
            // Solo el mes en curso: los anteriores no se mezclan con los topes de ahora
            const res = await fetch(`/api/budgets?year=${now.getFullYear()}&month=${now.getMonth() + 1}`)
            if (res.ok) {
                const data = await res.json()
                setBudgets(Array.isArray(data) ? data : [])
            }
        } finally {
            setIsLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchBudgets()
    }, [fetchBudgets])

    const caps = budgets.filter((b) => targetOf(b) !== "ALL")
    const now = new Date()

    const handleDeleteBudget = async (id: string) => {
        setBudgets((prev) => prev.filter((b) => b.id !== id))
        await fetch(`/api/budgets/${id}`, { method: "DELETE" })
        toast.info("Presupuesto eliminado")
    }

    const exchangeWarning = rateWarning({
        base,
        used: [...budgets.map((b) => b.currencyCode), ...(accounts || []).map((a: any) => a.currencyCode)],
        records: (rates || []) as any,
    })
    const currentMonthName = format(new Date(), "MMMM", { locale: es })

    if (isLoading) {
        return (
            <div className="space-y-5">
                <Skeleton className="h-64 rounded-[2rem]" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Skeleton className="h-56 rounded-3xl" />
                    <Skeleton className="h-56 rounded-3xl" />
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-5 animate-in fade-in duration-300">
            {/* 1. CLEVER HERO BANNER FOR PRESUPUESTOS (Clever Screenshots 12 & 26) */}
            <section className="rounded-[2rem] bg-primary text-primary-foreground p-6 sm:p-7 shadow-lg shadow-primary/15 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                        Presupuestos
                    </h1>

                    <div className="flex items-center gap-2">
                        <ScopeSwitch />

                        <ModuleHelp hero />
                        <div className="bg-white text-[#0B1B3F] rounded-full h-9 w-9 flex items-center justify-center shadow-xs">
                            <NotificationsPopover />
                        </div>
                    </div>
                </div>

                {/* Un presupuesto por cada moneda habilitada */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    {enabled.map((code) => {
                        const budget = budgets.find((item) => (item.currencyCode || base) === code && targetOf(item) === "ALL")
                        return (
                            <div
                                key={code}
                                className="md:col-span-5 rounded-3xl bg-white/12 border border-white/20 p-5 flex flex-col justify-between gap-4"
                            >
                                {budget ? (
                                    <>
                                        <div className="flex items-start justify-between">
                                            <button type="button" className="text-left cursor-pointer" onClick={() => setWizard({ budget })}>
                                                <p className="text-sm font-black text-white">Presupuesto en {code}</p>
                                                <p className="text-2xl font-black tabular-nums text-white mt-1">
                                                    {formatMoney(budget.amount, code)}
                                                </p>
                                                <p className="text-[11px] font-bold text-white/75">Tocar para editar</p>
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={`Eliminar presupuesto en ${code}`}
                                                onClick={() => handleDeleteBudget(budget.id)}
                                                className="h-8 w-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                        <div className="space-y-1.5">
                                            <div className="h-2 w-full rounded-full bg-white/20 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full bg-white transition-all duration-700"
                                                    style={{ width: `${Math.min(100, budget.stats?.percentage || 0)}%` }}
                                                />
                                            </div>
                                            <p className="text-xs text-white/85 font-semibold">
                                                {budgetText(budgetTotalType, budget.stats?.spent || 0, Number(budget.amount), (n) => formatMoney(n, code))} ·{" "}
                                                {Math.round(budget.stats?.percentage || 0)}%
                                            </p>
                                            <p className="text-xs text-white font-extrabold">
                                                {(budget.stats?.remaining ?? 0) < 0
                                                    ? `Te pasaste por ${formatMoney(Math.abs(budget.stats.remaining), code)}`
                                                    : `Puedes gastar ${formatMoney(dailyAllowance(budget.amount, budget.stats?.spent || 0, now.getFullYear(), now.getMonth() + 1).perDay, code)} al día`}
                                            </p>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <div className="space-y-1">
                                            <h2 className="text-base font-black text-white">Presupuesto en {code}</h2>
                                            <p className="text-xs text-white/80 leading-relaxed">
                                                Aún no tienes un presupuesto en {code} para {currentMonthName}.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setWizard({ preset: { currency: code } })}
                                            className="w-full py-3 rounded-full bg-white text-primary font-black text-xs shadow-sm hover:bg-white/95 transition-colors cursor-pointer"
                                        >
                                            Crear presupuesto
                                        </button>
                                    </>
                                )}
                            </div>
                        )
                    })}

                    <div className="md:col-span-2">
                        <button
                            type="button"
                            onClick={() => setCurrencyDialog(true)}
                            className="w-full h-full min-h-[140px] rounded-3xl border-2 border-dashed border-white/35 hover:border-white/70 hover:bg-white/10 p-4 flex flex-col items-center justify-center gap-2 transition-all cursor-pointer"
                        >
                            <span className="h-10 w-10 rounded-full bg-white/20 flex items-center justify-center text-white">
                                <Plus className="h-5 w-5" />
                            </span>
                            <span className="text-xs font-extrabold text-white">Habilitar moneda</span>
                        </button>
                    </div>
                </div>
                <EnableCurrencyDialog open={currencyDialog} onOpenChange={setCurrencyDialog} />
            </section>

            {exchangeWarning && (
                <Link
                    href="/dashboard/settings/exchange-rates"
                    className="block rounded-2xl bg-tint-peach text-[#7A2E00] dark:text-[#FFB08A] px-4 py-3 text-sm font-bold"
                >
                    {exchangeWarning}
                </Link>
            )}

            {/* 2. POR CATEGORÍA & POR TARJETA O CUENTA (Clever Screenshots 12 & 26) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Por categoría */}
                <div className="lg:col-span-7 rounded-3xl bg-card border border-border/70 p-6 space-y-4 shadow-xs">
                    <div>
                        <h2 className="text-base font-black text-foreground">Por categoría</h2>
                        <p className="text-xs text-muted-foreground">
                            Ponle un tope a lo que más gastas
                        </p>
                    </div>

                    <div className="space-y-2.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            SIN TOPE
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {/* Categorías reales sin tope, con su icono */}
                            {(expenseCategories || [])
                                .filter((c: any) => !caps.some((budget) => budget.includeCategories?.includes(c.id)))
                                .slice(0, 8)
                                .map((category: any) => (
                                    <button
                                        key={category.id}
                                        type="button"
                                        onClick={() => setWizard({ preset: { currency: base, categoryId: category.id } })}
                                        className="inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1.5 rounded-full border border-dashed border-border hover:border-primary hover:bg-primary/5 text-xs font-bold cursor-pointer"
                                    >
                                        <CategoryBadge category={category} className="h-6 w-6" />
                                        {category.name}
                                    </button>
                                ))}
                            <Link
                                href="/dashboard/settings/categories"
                                className="px-3 py-2 text-xs font-extrabold text-primary hover:underline"
                            >
                                Ver todas
                            </Link>
                        </div>
                    </div>

                    {caps.length > 0 && (
                        <div className="pt-3 border-t border-border/50 space-y-2.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                TOPES ACTIVOS
                            </p>
                            {caps.map((b) => {
                                const percent = Math.round(b.stats?.percentage || 0)
                                return (
                                    <div key={b.id} className="p-3.5 rounded-2xl bg-muted/35 flex items-center gap-3">
                                        <button type="button" onClick={() => setWizard({ budget: b })} className="min-w-0 flex-1 space-y-1.5 text-left cursor-pointer">
                                            <span className="flex justify-between gap-3 text-xs font-extrabold text-foreground">
                                                <span className="truncate">{b.name}</span>
                                                <span className={percent > 100 ? "text-rose-500" : "text-muted-foreground"}>{percent}%</span>
                                            </span>
                                            {/* Respeta Ajustes › Tema y estilo › Barras de progreso */}
                                            <Progress
                                                value={Math.min(100, percent)}
                                                indicatorColor={percent > 100 ? "#F43F5E" : percent >= 80 ? "#ED3900" : "#0032A8"}
                                                className="bg-muted"
                                            />
                                            <span className="block text-[11px] text-muted-foreground">
                                                {budgetText(budgetTotalType, b.stats?.spent || 0, Number(b.amount), (n) => formatMoney(n, b.currencyCode))}
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            aria-label={`Eliminar ${b.name}`}
                                            onClick={() => handleDeleteBudget(b.id)}
                                            className="h-8 w-8 shrink-0 rounded-full hover:bg-rose-500/10 text-muted-foreground hover:text-rose-500 flex items-center justify-center cursor-pointer"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>

                {/* Por tarjeta o cuenta */}
                <div className="lg:col-span-5 rounded-3xl bg-card border border-border/70 p-6 space-y-4 shadow-xs">
                    <div>
                        <h2 className="text-base font-black text-foreground">
                            Por tarjeta o cuenta
                        </h2>
                        <p className="text-xs text-muted-foreground">
                            Un tope para lo que sale por cada una
                        </p>
                    </div>

                    {accounts.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                            Agrega tus tarjetas o cuentas en{" "}
                            <Link
                                href="/dashboard/accounts"
                                className="font-extrabold text-primary hover:underline"
                            >
                                Tarjetas
                            </Link>{" "}
                            para ponerles tope.
                        </p>
                    ) : (
                        <div className="space-y-2.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                SIN TOPE
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {accounts
                                    .filter((acc) => !caps.some((budget) => budget.accountIds?.includes(acc.id)))
                                    .map((acc) => (
                                    <button
                                        key={acc.id}
                                        type="button"
                                        onClick={() => setWizard({ preset: { currency: acc.currencyCode || base, accountId: acc.id } })}
                                        className="px-3.5 py-2 rounded-full border border-dashed border-border hover:border-primary hover:bg-primary/5 text-xs font-bold text-foreground transition-colors cursor-pointer"
                                    >
                                        + {acc.name}
                                        {acc.lastFourDigits ? ` •••• ${acc.lastFourDigits}` : ""}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <BudgetWizard
                open={wizard !== null}
                onClose={() => setWizard(null)}
                onSaved={fetchBudgets}
                budget={wizard?.budget}
                preset={wizard?.preset}
            />
        </div>
    )
}
