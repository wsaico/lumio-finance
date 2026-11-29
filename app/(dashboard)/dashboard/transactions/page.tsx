"use client"

import { TransactionDetail } from "@/components/transactions/transaction-detail"
import { flowOf } from "@/lib/finance/overview"
import { useScope } from "@/hooks/useScope"
import { useEnabledCurrencies } from "@/hooks/useEnabledCurrencies"
import { getCurrencySymbol } from "@/lib/currencies"
import { useState, useMemo } from "react"
import Link from "next/link"
import {
    Search,
    FileSpreadsheet,
    Coins,
    ChevronDown,
} from "lucide-react"
import { format, isToday, isYesterday } from "date-fns"
import { es } from "date-fns/locale"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import {
    CleverBrandBanner,
    getDefaultPeriodRange,
    type PeriodRangeState,
} from "@/components/layout/clever-brand-banner"
import { CategoryIcon } from "@/components/icons/category-icon"
import { useTransactions } from "@/hooks/useTransactions"
import { useFormat } from "@/hooks/useFormat"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

type TxTab = "ALL" | "EXPENSE" | "INCOME"

export default function CleverTransactionsPage() {
    const { formatMoney } = useFormat()
    const { base, enabled: enabledCurrencies } = useEnabledCurrencies()
    const { transactions, isLoading, deleteTransaction } = useTransactions({})

    const { inScope } = useScope()
    const [period, setPeriod] = useState<PeriodRangeState>(getDefaultPeriodRange)
    const [currencyFilter, setCurrencyFilter] = useState("ALL")
    const [tab, setTab] = useState<TxTab>("ALL")
    const [searchQuery, setSearchQuery] = useState("")

    const [editingTx, setEditingTx] = useState<any | null>(null)

    const handleDeleteTx = async (id: string) => {
        try {
            await deleteTransaction.mutateAsync(id)
            if (editingTx?.id === id) setEditingTx(null)
        } catch {
            toast.error("No se pudo eliminar el movimiento")
        }
    }

    const filteredTxs = useMemo(() => {
        return (transactions || []).filter((t: any) => {
            const type = t.transactionType || t.transaction_type
            if (tab === "EXPENSE" && type !== "EXPENSE") return false
            if (tab === "INCOME" && type !== "INCOME") return false

            const cur = (t.currencyCode || t.currency_code || "PEN").toUpperCase()
            if (currencyFilter !== "ALL" && cur !== currencyFilter) return false

            const d = new Date(t.transactionDate || t.transaction_date || Date.now())
            if (d < period.from || d > new Date(period.to.getTime() + 86399999)) return false

            if (!inScope(t)) return false

            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase()
                const desc = String(t.description || "").toLowerCase()
                const catName = String(t.category?.name || "").toLowerCase()
                const accName = String(t.account?.name || "").toLowerCase()
                const amtStr = String(t.amount || "")
                if (
                    !desc.includes(q) &&
                    !catName.includes(q) &&
                    !accName.includes(q) &&
                    !amtStr.includes(q)
                ) {
                    return false
                }
            }
            return true
        })
    }, [transactions, tab, currencyFilter, period, inScope, searchQuery])

    const { totalExpenses, totalIncomes, groupedByDay } = useMemo(() => {
        let exp = 0
        let inc = 0
        const dayGroups = new Map<string, { label: string; dayTotalExpense: number; items: any[] }>()

        for (const t of filteredTxs) {
            const flow = flowOf({
                amount: t.amount,
                transaction_type: t.transactionType,
                currency_code: t.currencyCode,
                transaction_date: t.transactionDate,
                loan_id: t.loanId,
                savings_goal_id: t.savingsGoalId,
                metadata: t.metadata,
            })
            const amt = Math.abs(Number(t.amount || 0))
            // Otras monedas no se suman a la principal
            const counts = (t.currencyCode || base) === base
            if (counts && flow === "INCOME") inc += amt
            if (counts && flow === "EXPENSE") exp += amt

            const dt = new Date(t.transactionDate || Date.now())
            const key = format(dt, "yyyy-MM-dd")
            if (!dayGroups.has(key)) {
                const date = format(dt, "d 'de' MMMM", { locale: es })
                const label = isToday(dt) ? `Hoy · ${date}` : isYesterday(dt) ? `Ayer · ${date}` : date
                dayGroups.set(key, { label, dayTotalExpense: 0, items: [] })
            }
            const group = dayGroups.get(key)!
            if (counts && flow === "EXPENSE") group.dayTotalExpense += amt
            group.items.push(t)
        }

        return {
            totalExpenses: exp,
            totalIncomes: inc,
            groupedByDay: Array.from(dayGroups.values()),
        }
    }, [filteredTxs, base])


    return (
        <div className="flex items-start gap-5 animate-in fade-in duration-300">
            {/* MAIN COLUMN */}
            <div className="flex-1 min-w-0 space-y-4">
                {/* CLEVER HERO BANNER FOR MOVIMIENTOS (Clever Screenshots 19, 20 & Mobile 7) */}
                <CleverBrandBanner
                    hideSearch
                    title="Movimientos"
                    backHref="/dashboard"
                    period={period}
                    onPeriodChange={setPeriod}
                    showCurrencyCards={false}
                    rightExtra={
                        <>
                            {/* Currency Pill */}
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white text-foreground font-bold text-xs shadow-xs cursor-pointer"
                                    >
                                        <Coins className="h-3.5 w-3.5 text-primary" />
                                        <span>
                                            {currencyFilter === "ALL" ? "Moneda" : currencyFilter}
                                        </span>
                                        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="rounded-2xl p-1.5">
                                    <DropdownMenuItem
                                        onClick={() => setCurrencyFilter("ALL")}
                                        className="rounded-xl font-bold text-xs cursor-pointer"
                                    >
                                        Todas las monedas
                                    </DropdownMenuItem>
                                    {enabledCurrencies.map((code) => (
                                        <DropdownMenuItem key={code} onClick={() => setCurrencyFilter(code)} className="rounded-xl font-bold text-xs cursor-pointer">
                                            {code} ({getCurrencySymbol(code)})
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>

                            <Link
                                href="/dashboard/reports"
                                className="h-9 w-9 rounded-full bg-white text-foreground hover:bg-white/90 flex items-center justify-center shadow-xs"
                                title="Exportar movimientos"
                            >
                                <FileSpreadsheet className="h-4 w-4" />
                            </Link>

                        </>
                    }
                >
                    {/* Segmented Filter Tabs + Search Input inside Hero Banner */}
                    <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3 pt-1">
                        <div className="grid grid-cols-3 bg-black/20 p-1 rounded-full md:w-72 shrink-0">
                            {(
                                [
                                    { id: "ALL", label: "Todos" },
                                    { id: "EXPENSE", label: "Gastos" },
                                    { id: "INCOME", label: "Ingresos" },
                                ] as const
                            ).map((t) => (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => setTab(t.id)}
                                    className={cn(
                                        "py-2 px-3 rounded-full text-xs font-extrabold transition-all cursor-pointer",
                                        tab === t.id
                                            ? "bg-action-gradient text-white shadow-sm"
                                            : "text-white/80 hover:text-white"
                                    )}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        <div className="relative flex-1">
                            <Search className="h-4 w-4 text-muted-foreground absolute left-4 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Buscar comercio, categoría, cuenta o monto"
                                className="w-full h-11 pl-10 pr-4 rounded-full bg-white text-foreground placeholder:text-muted-foreground text-xs sm:text-sm font-medium focus:outline-none shadow-xs"
                            />
                        </div>
                    </div>
                </CleverBrandBanner>

                <dl className="grid grid-cols-3 gap-3">
                    {[
                        { label: "Gastos", value: totalExpenses, tone: "text-foreground" },
                        { label: "Ingresos", value: totalIncomes, tone: "text-emerald-600 dark:text-emerald-400" },
                        { label: "Balance", value: totalIncomes - totalExpenses, tone: "text-primary" },
                    ].map((item) => (
                        <div key={item.label} className="rounded-2xl bg-card border border-border/70 px-4 py-3 min-w-0">
                            <dt className="text-[11px] font-bold text-muted-foreground">{item.label}</dt>
                            <dd className={cn("text-base sm:text-lg font-black tabular-nums truncate", item.tone)}>{formatMoney(item.value, base)}</dd>
                        </div>
                    ))}
                </dl>

                {isLoading ? (
                    <div className="space-y-2.5">
                        {[1, 2, 3, 4, 5].map((i) => (
                            <Skeleton key={i} className="h-16 rounded-2xl" />
                        ))}
                    </div>
                ) : filteredTxs.length === 0 ? (
                    <div className="rounded-3xl bg-card border border-border/70 p-12 text-center space-y-3">
                        <p className="text-base font-extrabold">No hay movimientos en este periodo</p>
                        <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                            Registra uno con la barra de abajo o cambia el periodo.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {groupedByDay.map((group) => (
                            <section key={group.label} className="space-y-2">
                                <div className="px-2 flex items-center justify-between text-xs font-bold text-muted-foreground">
                                    <h2 className="capitalize">{group.label}</h2>
                                    {group.dayTotalExpense > 0 && <span>Gastaste {formatMoney(group.dayTotalExpense, base)}</span>}
                                </div>
                                <ul className="rounded-3xl bg-card border border-border/70 overflow-hidden divide-y divide-border/50">
                                    {group.items.map((tx: any) => {
                                        const cat = tx.category || {}
                                        const type = tx.transactionType
                                        const color = cat.color || "#0032A8"
                                        const detail = [
                                            type === "TRANSFER" ? "Transferencia" : cat.name || "Sin categoría",
                                            tx.metadata?.sourceLabel || tx.account?.name,
                                            tx.documentNumber && `N° ${tx.documentNumber}`,
                                        ]
                                            .filter(Boolean)
                                            .join(" · ")
                                        return (
                                            <li key={tx.id}>
                                                <button
                                                    type="button"
                                                    aria-pressed={editingTx?.id === tx.id}
                                                    onClick={() => setEditingTx(tx)}
                                                    className={cn(
                                                        "w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-primary/5 cursor-pointer",
                                                        editingTx?.id === tx.id && "bg-primary/10"
                                                    )}
                                                >
                                                    <span
                                                        className="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
                                                        style={{ backgroundColor: `${color}18`, color }}
                                                    >
                                                        <CategoryIcon name={cat.icon || "tag"} className="h-5 w-5" />
                                                    </span>
                                                    <span className="flex-1 min-w-0">
                                                        <span className="block text-sm font-extrabold truncate">{tx.description || "Movimiento"}</span>
                                                        <span className="block text-xs text-muted-foreground truncate">{detail}</span>
                                                    </span>
                                                    <span className="text-right shrink-0">
                                                        <span
                                                            className={cn(
                                                                "block text-sm font-black tabular-nums",
                                                                type === "INCOME" && "text-emerald-600 dark:text-emerald-400"
                                                            )}
                                                        >
                                                            {type === "INCOME" ? "+ " : ""}
                                                            {formatMoney(tx.amount, tx.currencyCode)}
                                                        </span>
                                                        <span className="block text-[11px] text-muted-foreground">
                                                            {format(new Date(tx.transactionDate), "h:mm a", { locale: es })}
                                                        </span>
                                                    </span>
                                                </button>
                                            </li>
                                        )
                                    })}
                                </ul>
                            </section>
                        ))}
                    </div>
                )}
            </div>

            {editingTx && (
                <TransactionDetail
                    key={editingTx.id}
                    transaction={editingTx}
                    onClose={() => setEditingTx(null)}
                    onDelete={handleDeleteTx}
                />
            )}
        </div>
    )
}
