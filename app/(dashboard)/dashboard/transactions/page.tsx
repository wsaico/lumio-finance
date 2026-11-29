"use client"

import React, { useState, useMemo } from "react"
import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import {
    Search,
    Plus,
    Pencil,
    Trash2,
    FileSpreadsheet,
    Coins,
    ChevronDown,
    CreditCard,
    Wallet,
    ArrowDownLeft,
    ArrowUpRight,
    User,
    Building2,
    X,
    Loader2,
} from "lucide-react"
import { format, isToday, isYesterday } from "date-fns"
import { es } from "date-fns/locale"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
    CleverBrandBanner,
    getDefaultPeriodRange,
    type PeriodRangeState,
    type ProfileScopeFilter,
} from "@/components/layout/clever-brand-banner"
import { CategoryIcon } from "@/components/icons/category-icon"
import { useTransactions } from "@/hooks/useTransactions"
import { useCategories } from "@/hooks/useCategories"
import { useFormat } from "@/hooks/useFormat"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

type TxTab = "ALL" | "EXPENSE" | "INCOME"

export default function CleverTransactionsPage() {
    const queryClient = useQueryClient()
    const { formatMoney } = useFormat()
    const { transactions, isLoading, deleteTransaction } = useTransactions({})
    const { expense: expenseCategories, income: incomeCategories } = useCategories()

    const [profileScope, setProfileScope] = useState<ProfileScopeFilter>("ALL")
    const [period, setPeriod] = useState<PeriodRangeState>(getDefaultPeriodRange)
    const [currencyFilter, setCurrencyFilter] = useState<"ALL" | "PEN" | "USD">("ALL")
    const [tab, setTab] = useState<TxTab>("ALL")
    const [searchQuery, setSearchQuery] = useState("")

    // Right Slide-Over Drawer State ("Editar transacción" — Clever Screenshot 19)
    const [editingTx, setEditingTx] = useState<any | null>(null)
    const [editType, setEditType] = useState<"EXPENSE" | "INCOME">("EXPENSE")
    const [editAmount, setEditAmount] = useState("")
    const [editCurrency, setEditCurrency] = useState<"PEN" | "USD">("PEN")
    const [editProfile, setEditProfile] = useState<"PERSONAL" | "BUSINESS">("PERSONAL")
    const [editCategoryId, setEditCategoryId] = useState("")
    const [editVendor, setEditVendor] = useState("")
    const [editNotes, setEditNotes] = useState("")
    const [savingEdit, setSavingEdit] = useState(false)

    const openEditDrawer = (tx: any) => {
        setEditingTx(tx)
        const typ = (tx.transactionType || tx.transaction_type) === "INCOME" ? "INCOME" : "EXPENSE"
        setEditType(typ)
        setEditAmount(String(Math.abs(Number(tx.amount || 0))))
        setEditCurrency(
            (tx.currencyCode || tx.currency_code || "PEN").toUpperCase() === "USD" ? "USD" : "PEN"
        )
        const tags: string[] = Array.isArray(tx.tags) ? tx.tags : []
        const isBiz = tx.metadata?.profileScope === "BUSINESS" || tags.includes("Empresa")
        setEditProfile(isBiz ? "BUSINESS" : "PERSONAL")
        setEditCategoryId(
            tx.expenseCategoryId ||
                tx.expense_category_id ||
                tx.incomeCategoryId ||
                tx.income_category_id ||
                tx.category?.id ||
                ""
        )
        setEditVendor(tx.description || "")
        setEditNotes(tx.notes || "")
    }

    const handleSaveEdit = async () => {
        if (!editingTx) return
        setSavingEdit(true)
        try {
            const res = await fetch(`/api/transactions`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id: editingTx.id,
                    type: editType,
                    amount: parseFloat(editAmount) || Number(editingTx.amount || 0),
                    currency: editCurrency,
                    description: editVendor.trim() || editingTx.description,
                    notes: editNotes.trim(),
                    categoryId: editCategoryId || undefined,
                    tags: [editProfile === "BUSINESS" ? "Empresa" : "Personal"],
                    metadata: {
                        ...(editingTx.metadata || {}),
                        profileScope: editProfile,
                    },
                }),
            })
            if (!res.ok) throw new Error("No se pudo actualizar la transacción")
            await queryClient.invalidateQueries({ queryKey: ["transactions"] })
            toast.success("Transacción actualizada")
            setEditingTx(null)
        } catch (err: any) {
            toast.error(err?.message || "Error al guardar cambios")
        } finally {
            setSavingEdit(false)
        }
    }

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

            if (profileScope !== "ALL") {
                const tags: string[] = Array.isArray(t.tags) ? t.tags : []
                const metaScope = t.metadata?.profileScope
                if (profileScope === "BUSINESS") {
                    if (metaScope !== "BUSINESS" && !tags.includes("Empresa")) return false
                } else if (profileScope === "PERSONAL") {
                    if (metaScope === "BUSINESS" || tags.includes("Empresa")) return false
                }
            }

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
    }, [transactions, tab, currencyFilter, period, profileScope, searchQuery])

    const { totalExpenses, totalIncomes, groupedByDay } = useMemo(() => {
        let exp = 0
        let inc = 0
        const dayGroups = new Map<
            string,
            { label: string; dayTotalExpense: number; items: any[] }
        >()

        for (const t of filteredTxs) {
            const type = t.transactionType || t.transaction_type
            const amt = Math.abs(Number(t.amount || 0))
            if (type === "INCOME") inc += amt
            else exp += amt

            const dt = new Date(t.transactionDate || t.transaction_date || Date.now())
            const key = format(dt, "yyyy-MM-dd")
            if (!dayGroups.has(key)) {
                const label = isToday(dt)
                    ? `HOY · ${format(dt, "d 'DE' MMMM", { locale: es }).toUpperCase()}`
                    : isYesterday(dt)
                      ? `AYER · ${format(dt, "d 'DE' MMMM", { locale: es }).toUpperCase()}`
                      : format(dt, "d MMM. yyyy", { locale: es }).toUpperCase()
                dayGroups.set(key, { label, dayTotalExpense: 0, items: [] })
            }
            const g = dayGroups.get(key)!
            if (type === "EXPENSE") g.dayTotalExpense += amt
            g.items.push(t)
        }

        return {
            totalExpenses: exp,
            totalIncomes: inc,
            groupedByDay: Array.from(dayGroups.values()),
        }
    }, [filteredTxs])

    const categoryOptions = editType === "INCOME" ? incomeCategories || [] : expenseCategories || []

    return (
        <div className="flex items-start gap-5 animate-in fade-in duration-300">
            {/* MAIN COLUMN */}
            <div className="flex-1 min-w-0 space-y-4">
                {/* CLEVER HERO BANNER FOR MOVIMIENTOS (Clever Screenshots 19, 20 & Mobile 7) */}
                <CleverBrandBanner
                    hideSearch
                    title="Movimientos"
                    backHref="/dashboard"
                    profileScope={profileScope}
                    onProfileScopeChange={setProfileScope}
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
                                    <DropdownMenuItem
                                        onClick={() => setCurrencyFilter("PEN")}
                                        className="rounded-xl font-bold text-xs cursor-pointer"
                                    >
                                        Soles (PEN)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        onClick={() => setCurrencyFilter("USD")}
                                        className="rounded-xl font-bold text-xs cursor-pointer"
                                    >
                                        Dólares (USD)
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>

                            <Link
                                href="/dashboard/reports"
                                className="h-9 w-9 rounded-full bg-white text-foreground hover:bg-white/90 flex items-center justify-center shadow-xs"
                                title="Exportar movimientos"
                            >
                                <FileSpreadsheet className="h-4 w-4" />
                            </Link>

                            <Link
                                href="/dashboard/transactions/new"
                                className="h-9 w-9 rounded-full bg-white text-foreground hover:bg-white/90 flex items-center justify-center shadow-xs"
                                title="Nuevo movimiento"
                            >
                                <Plus className="h-4.5 w-4.5" />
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
                                            ? "bg-white text-foreground shadow-xs"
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

                {/* SUB-BAR TOTALS: Gastos S/ X · Ingresos S/ Y */}
                <div className="px-2 flex items-center gap-2 text-xs sm:text-sm font-semibold text-muted-foreground">
                    <span>
                        Gastos{" "}
                        <strong className="text-foreground font-black tabular-nums">
                            {formatMoney(totalExpenses, "PEN")}
                        </strong>
                    </span>
                    <span>·</span>
                    <span>
                        Ingresos{" "}
                        <strong className="text-emerald-600 dark:text-emerald-400 font-black tabular-nums">
                            {formatMoney(totalIncomes, "PEN")}
                        </strong>
                    </span>
                </div>

                {isLoading ? (
                    <div className="space-y-2.5">
                        {[1, 2, 3, 4, 5].map((i) => (
                            <Skeleton key={i} className="h-16 rounded-2xl" />
                        ))}
                    </div>
                ) : filteredTxs.length === 0 ? (
                    <div className="rounded-3xl bg-card border border-border/70 p-12 text-center space-y-3">
                        <p className="text-base font-extrabold text-foreground">
                            No hay movimientos en este periodo
                        </p>
                        <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                            Registra un gasto manual o vincula tu correo en Inicio para importar tus notificaciones bancarias.
                        </p>
                        <Button asChild className="rounded-full font-extrabold text-xs px-5">
                            <Link href="/dashboard/transactions/new">+ Registrar movimiento</Link>
                        </Button>
                    </div>
                ) : (
                    <>
                        {/* DESKTOP TABLE VIEW (Clever Screenshots 19 & 20) */}
                        <div className="hidden md:block rounded-3xl bg-card border border-border/70 overflow-hidden shadow-xs">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-border/60 text-[11px] font-bold text-muted-foreground">
                                        <th className="py-3.5 pl-5 pr-2 w-8">
                                            <span className="h-4 w-4 rounded-full border border-border inline-block" />
                                        </th>
                                        <th className="py-3.5 px-3">Comercio</th>
                                        <th className="py-3.5 px-3">Categoría</th>
                                        <th className="py-3.5 px-3 text-right">Monto</th>
                                        <th className="py-3.5 px-3">Fuente</th>
                                        <th className="py-3.5 px-3">Fecha</th>
                                        <th className="py-3.5 px-3">Descripción</th>
                                        <th className="py-3.5 pr-5 pl-2 text-right">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/50 text-xs">
                                    {filteredTxs.map((tx: any) => {
                                        const cat = tx.category || {}
                                        const acc = tx.account || {}
                                        const isIncome =
                                            (tx.transactionType || tx.transaction_type) === "INCOME"
                                        const dt = new Date(
                                            tx.transactionDate || tx.transaction_date || Date.now()
                                        )
                                        const isSelected = editingTx?.id === tx.id
                                        const sourceLabel =
                                            tx.metadata?.sourceLabel ||
                                            (acc.lastFourDigits
                                                ? `${acc.name} ••${acc.lastFourDigits}`
                                                : acc.name || "Efectivo")

                                        return (
                                            <tr
                                                key={tx.id}
                                                onClick={() => openEditDrawer(tx)}
                                                className={cn(
                                                    "hover:bg-primary/5 transition-colors cursor-pointer",
                                                    isSelected && "bg-primary/10"
                                                )}
                                            >
                                                <td className="py-3.5 pl-5 pr-2">
                                                    <span
                                                        className={cn(
                                                            "h-4 w-4 rounded-full border inline-block",
                                                            isSelected
                                                                ? "border-primary bg-primary"
                                                                : "border-muted-foreground/35"
                                                        )}
                                                    />
                                                </td>
                                                <td className="py-3.5 px-3">
                                                    <div className="flex items-center gap-3">
                                                        <div
                                                            className="h-9 w-9 rounded-full flex items-center justify-center shrink-0"
                                                            style={{
                                                                backgroundColor: `${cat.color || "#F43F5E"}18`,
                                                                color: cat.color || "#F43F5E",
                                                            }}
                                                        >
                                                            <CategoryIcon
                                                                name={cat.icon || "heart-handshake"}
                                                                className="h-4.5 w-4.5"
                                                            />
                                                        </div>
                                                        <span className="font-extrabold text-foreground truncate max-w-[180px]">
                                                            {tx.description || "Movimiento"}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="py-3.5 px-3">
                                                    <span
                                                        className="px-2.5 py-1 rounded-full text-[11px] font-bold inline-block truncate max-w-[140px]"
                                                        style={{
                                                            backgroundColor: `${cat.color || "#F43F5E"}16`,
                                                            color: cat.color || "#F43F5E",
                                                        }}
                                                    >
                                                        {cat.name || "Apoyo a terceros"}
                                                    </span>
                                                </td>
                                                <td className="py-3.5 px-3 text-right font-black tabular-nums text-sm">
                                                    <span
                                                        className={
                                                            isIncome
                                                                ? "text-emerald-600 dark:text-emerald-400"
                                                                : "text-foreground"
                                                        }
                                                    >
                                                        {isIncome ? "+ " : ""}
                                                        {formatMoney(
                                                            tx.amount,
                                                            tx.currencyCode || tx.currency_code
                                                        )}
                                                    </span>
                                                </td>
                                                <td className="py-3.5 px-3 text-muted-foreground font-semibold">
                                                    <span className="inline-flex items-center gap-1.5">
                                                        <CreditCard className="h-3.5 w-3.5 text-muted-foreground/70" />
                                                        {sourceLabel}
                                                    </span>
                                                </td>
                                                <td className="py-3.5 px-3">
                                                    <p className="font-semibold text-foreground">
                                                        {format(dt, "d MMM. yyyy", { locale: es })}
                                                    </p>
                                                    <p className="text-[11px] text-muted-foreground">
                                                        {format(dt, "h:mm a", { locale: es })}
                                                    </p>
                                                </td>
                                                <td className="py-3.5 px-3 text-muted-foreground truncate max-w-[160px]">
                                                    {tx.notes || "—"}
                                                </td>
                                                <td
                                                    className="py-3.5 pr-5 pl-2 text-right"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <div className="inline-flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditDrawer(tx)}
                                                            className="h-8 w-8 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                                                        >
                                                            <Pencil className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteTx(tx.id)}
                                                            className="h-8 w-8 rounded-full hover:bg-rose-500/10 flex items-center justify-center text-muted-foreground hover:text-rose-500 cursor-pointer"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* MOBILE GROUPED DAY CARDS VIEW (Clever Mobile Screenshot 7) */}
                        <div className="md:hidden space-y-4">
                            {groupedByDay.map((group) => (
                                <div key={group.label} className="space-y-2">
                                    <div className="px-1 flex items-center justify-between text-[11px] font-bold text-muted-foreground">
                                        <span>{group.label}</span>
                                        <span>
                                            Gastaste {formatMoney(group.dayTotalExpense, "PEN")}
                                        </span>
                                    </div>
                                    <div className="space-y-2">
                                        {group.items.map((tx: any) => {
                                            const cat = tx.category || {}
                                            const acc = tx.account || {}
                                            const isIncome =
                                                (tx.transactionType || tx.transaction_type) ===
                                                "INCOME"
                                            const dt = new Date(
                                                tx.transactionDate ||
                                                    tx.transaction_date ||
                                                    Date.now()
                                            )
                                            const sourceLabel =
                                                tx.metadata?.sourceLabel ||
                                                (acc.lastFourDigits
                                                    ? `${acc.name} ••${acc.lastFourDigits}`
                                                    : acc.name || "Efectivo")

                                            return (
                                                <button
                                                    key={tx.id}
                                                    type="button"
                                                    onClick={() => openEditDrawer(tx)}
                                                    className="w-full rounded-2xl bg-card border border-border/70 p-3.5 flex items-center justify-between gap-3 text-left shadow-2xs"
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
                                                            <div className="flex items-center gap-1.5">
                                                                <p className="text-sm font-extrabold text-foreground truncate">
                                                                    {tx.description || "Movimiento"}
                                                                </p>
                                                                <span className="text-[11px] text-muted-foreground shrink-0">
                                                                    {format(dt, "h:mm a", {
                                                                        locale: es,
                                                                    })}
                                                                </span>
                                                            </div>
                                                            <p className="text-xs text-muted-foreground truncate mt-0.5">
                                                                {cat.name || "Apoyo a terceros"} ·{" "}
                                                                {sourceLabel}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <span
                                                        className={cn(
                                                            "text-sm font-black tabular-nums shrink-0",
                                                            isIncome
                                                                ? "text-emerald-600 dark:text-emerald-400"
                                                                : "text-foreground"
                                                        )}
                                                    >
                                                        {isIncome ? "+ " : ""}
                                                        {formatMoney(
                                                            tx.amount,
                                                            tx.currencyCode || tx.currency_code
                                                        )}
                                                    </span>
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* RIGHT SLIDE-OVER DRAWER: Editar transacción (Clever Screenshot 19) */}
            {editingTx && (
                <aside className="fixed inset-y-0 right-0 z-50 w-full sm:w-[380px] lg:static lg:w-[360px] lg:rounded-3xl bg-card border-l lg:border border-border/80 p-5 space-y-5 shadow-2xl lg:shadow-sm shrink-0 overflow-y-auto">
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-black text-foreground">
                            Editar transacción
                        </h2>
                        <button
                            type="button"
                            onClick={() => setEditingTx(null)}
                            className="h-8 w-8 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground cursor-pointer"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    {/* Summary Header */}
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-border/50">
                        <div className="flex items-center gap-3 min-w-0">
                            <div
                                className="h-10 w-10 rounded-full flex items-center justify-center shrink-0"
                                style={{
                                    backgroundColor: `${editingTx.category?.color || "#8B5CF6"}18`,
                                    color: editingTx.category?.color || "#8B5CF6",
                                }}
                            >
                                <CategoryIcon
                                    name={editingTx.category?.icon || "sparkles"}
                                    className="h-5 w-5"
                                />
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-black text-foreground truncate">
                                    {editVendor || editingTx.description}
                                </p>
                                <p className="text-[11px] text-muted-foreground truncate">
                                    {editingTx.category?.name || "General"} ·{" "}
                                    {editingTx.account?.name || "Cuenta"}
                                </p>
                            </div>
                        </div>
                        <span className="text-sm font-black tabular-nums text-foreground shrink-0">
                            {formatMoney(editingTx.amount, editCurrency)}
                        </span>
                    </div>

                    {/* Gasto / Ingreso Toggle */}
                    <div className="grid grid-cols-2 bg-muted/50 p-1 rounded-2xl border border-border/60">
                        <button
                            type="button"
                            onClick={() => setEditType("EXPENSE")}
                            className={cn(
                                "py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                                editType === "EXPENSE"
                                    ? "bg-card text-amber-600 shadow-xs"
                                    : "text-muted-foreground"
                            )}
                        >
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                            Gasto
                        </button>
                        <button
                            type="button"
                            onClick={() => setEditType("INCOME")}
                            className={cn(
                                "py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                                editType === "INCOME"
                                    ? "bg-card text-emerald-600 shadow-xs"
                                    : "text-muted-foreground"
                            )}
                        >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                            Ingreso
                        </button>
                    </div>

                    {/* Monto + Moneda */}
                    <div className="grid grid-cols-12 gap-2.5">
                        <div className="col-span-7 space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                MONTO
                            </label>
                            <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-amber-600">
                                    {editCurrency === "USD" ? "$" : "S/"}
                                </span>
                                <Input
                                    type="number"
                                    step="0.01"
                                    value={editAmount}
                                    onChange={(e) => setEditAmount(e.target.value)}
                                    className="h-11 pl-8 rounded-2xl font-black text-base"
                                />
                            </div>
                        </div>
                        <div className="col-span-5 space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                MONEDA
                            </label>
                            <Select
                                value={editCurrency}
                                onValueChange={(v: any) => setEditCurrency(v)}
                            >
                                <SelectTrigger className="h-11 rounded-2xl text-xs font-bold">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl">
                                    <SelectItem value="PEN">PEN (S/)</SelectItem>
                                    <SelectItem value="USD">USD ($)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Perfil: Personal | Empresa */}
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            PERFIL
                        </label>
                        <div className="grid grid-cols-2 bg-muted/50 p-1 rounded-2xl border border-border/60">
                            <button
                                type="button"
                                onClick={() => setEditProfile("PERSONAL")}
                                className={cn(
                                    "py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                                    editProfile === "PERSONAL"
                                        ? "bg-card text-primary shadow-xs"
                                        : "text-muted-foreground"
                                )}
                            >
                                <User className="h-3.5 w-3.5" />
                                Personal
                            </button>
                            <button
                                type="button"
                                onClick={() => setEditProfile("BUSINESS")}
                                className={cn(
                                    "py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer",
                                    editProfile === "BUSINESS"
                                        ? "bg-card text-primary shadow-xs"
                                        : "text-muted-foreground"
                                )}
                            >
                                <Building2 className="h-3.5 w-3.5" />
                                Empresa
                            </button>
                        </div>
                    </div>

                    {/* Categoría */}
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            CATEGORÍA
                        </label>
                        <Select value={editCategoryId} onValueChange={setEditCategoryId}>
                            <SelectTrigger className="h-11 rounded-2xl text-xs font-bold">
                                <SelectValue placeholder="Selecciona categoría" />
                            </SelectTrigger>
                            <SelectContent className="rounded-2xl max-h-60">
                                {categoryOptions.map((cat: any) => (
                                    <SelectItem key={cat.id} value={cat.id}>
                                        {cat.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Comercio */}
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            COMERCIO
                        </label>
                        <Input
                            value={editVendor}
                            onChange={(e) => setEditVendor(e.target.value)}
                            className="h-11 rounded-2xl text-xs font-bold"
                        />
                    </div>

                    {/* Notas */}
                    <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            NOTAS
                        </label>
                        <Input
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            placeholder="Añade una nota..."
                            className="h-11 rounded-2xl text-xs"
                        />
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => handleDeleteTx(editingTx.id)}
                            className="rounded-full font-bold text-xs text-rose-600 border-rose-500/30 hover:bg-rose-500/10"
                        >
                            <Trash2 className="h-4 w-4" />
                        </Button>
                        <Button
                            type="button"
                            disabled={savingEdit}
                            onClick={handleSaveEdit}
                            className="flex-1 h-11 rounded-full font-extrabold text-xs bg-primary text-primary-foreground shadow-md shadow-primary/20"
                        >
                            {savingEdit ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                "Guardar cambios"
                            )}
                        </Button>
                    </div>
                </aside>
            )}
        </div>
    )
}
