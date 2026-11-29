"use client"

import { useScope } from "@/hooks/useScope"
import { ScopeSwitch } from "@/components/business/scope-switch"
import { useState, useMemo, useEffect } from "react"
import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import {
    Plus,
    Pencil,
    Layers,
    Trash2,
    ArrowUpRight,
    ArrowDownLeft,
    Info,
    Settings,
    ArrowLeft,
} from "lucide-react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { Skeleton } from "@/components/ui/skeleton"
import { CardStack } from "@/components/accounts/card-stack"
import { AccountFormDialog } from "@/components/accounts/account-form-dialog"
import { ModuleHelp } from "@/components/layout/module-help"
import { NotificationsPopover } from "@/components/layout/notifications-popover"
import { CategoryIcon } from "@/components/icons/category-icon"
import { useAccounts } from "@/hooks/useAccounts"
import { useTransactions } from "@/hooks/useTransactions"
import { flowOf } from "@/lib/finance/overview"
import { useFormat } from "@/hooks/useFormat"
import { useEnabledCurrencies } from "@/hooks/useEnabledCurrencies"
import { getCurrencySymbol } from "@/lib/currencies"
import { AccountGroups } from "@/components/accounts/account-groups"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

export default function CleverCardsAndAccountsPage() {
    const queryClient = useQueryClient()
    const { formatMoney } = useFormat()
    const { accounts: allAccounts, isLoading } = useAccounts()
    const { scope, inScope } = useScope()
    // Las cuentas de la empresa no se mezclan con las personales
    const accounts = useMemo(
        () => (allAccounts || []).filter((a: any) => (a.profileScope || "PERSONAL") === scope),
        [allAccounts, scope]
    )
    const { transactions } = useTransactions({ limit: 1000 })

    const [modeTab, setModeTab] = useState<"DEBIT_AND_ACCOUNTS" | "CREDIT">("DEBIT_AND_ACCOUNTS")
    const { base } = useEnabledCurrencies()
    const [pickedCurrency, setPickedCurrency] = useState<string | null>(null)
    const currencyFilter = pickedCurrency || base
    // Solo las monedas en que tienes cuentas (la principal siempre)
    const currencyOptions = useMemo(
        () => Array.from(new Set([base, ...(accounts || []).map((a: any) => a.currencyCode).filter(Boolean)])),
        [base, accounts]
    )
    const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null)

    // null = cerrado; account null = alta
    const [form, setForm] = useState<{ account: any | null } | null>(null)

    const visibleAccounts = useMemo(() => {
        const list = accounts || []
        if (modeTab === "CREDIT") {
            return list.filter((a) => a.accountType === "CREDIT_CARD")
        }
        const debits = list.filter((a) => a.accountType !== "CREDIT_CARD")
        return debits.length > 0 ? debits : list
    }, [accounts, modeTab])

    useEffect(() => {
        if (visibleAccounts.length > 0 && !visibleAccounts.some((a) => a.id === selectedAccountId)) {
            setSelectedAccountId(visibleAccounts[0].id)
        }
    }, [visibleAccounts, selectedAccountId])

    const selectedAccount = useMemo(
        () => visibleAccounts.find((a) => a.id === selectedAccountId) || visibleAccounts[0] || null,
        [visibleAccounts, selectedAccountId]
    )

    // Compute per-account and global monthly outflows & inflows
    const { globalOutflow, globalInflow, perAccountStats } = useMemo(() => {
        let totalOut = 0
        let totalIn = 0
        const statsMap = new Map<
            string,
            { out: number; in: number; txCount: number; recentTxs: any[] }
        >()

        for (const acc of accounts || []) {
            statsMap.set(acc.id, { out: 0, in: 0, txCount: 0, recentTxs: [] })
        }

        const month = format(new Date(), "yyyy-MM")
        for (const t of (transactions || []).filter(inScope)) {
            const cur = (t.currencyCode || t.currency_code || "PEN").toUpperCase()
            const amt = Math.abs(Number(t.amount || 0))
            const flow = flowOf({
                amount: amt,
                transaction_type: t.transactionType || t.transaction_type,
                currency_code: cur,
                transaction_date: t.transactionDate || t.transaction_date || t.date,
                loan_id: t.loanId || t.loan_id,
                savings_goal_id: t.savingsGoalId || t.savings_goal_id,
                metadata: t.metadata,
            })
            const when = new Date(t.transactionDate || t.transaction_date || t.date)
            const thisMonth = !Number.isNaN(when.getTime()) && format(when, "yyyy-MM") === month
            const type = thisMonth ? flow : null
            const accId = t.accountId || t.account_id

            if (cur === currencyFilter) {
                if (type === "EXPENSE") totalOut += amt
                else if (type === "INCOME") totalIn += amt
            }

            if (accId && statsMap.has(accId)) {
                const entry = statsMap.get(accId)!
                if (type === "EXPENSE") entry.out += amt
                else if (type === "INCOME") entry.in += amt
                if (thisMonth) entry.txCount += 1
                if (entry.recentTxs.length < 6) {
                    entry.recentTxs.push(t)
                }
            }
        }

        return {
            globalOutflow: totalOut,
            globalInflow: totalIn,
            perAccountStats: statsMap,
        }
    }, [accounts, transactions, currencyFilter, inScope])

    const selectedStats = selectedAccount
        ? perAccountStats.get(selectedAccount.id) || {
              out: 0,
              in: 0,
              txCount: 0,
              recentTxs: [],
          }
        : { out: 0, in: 0, txCount: 0, recentTxs: [] }

    const openCreateModal = () => setForm({ account: null })
    const openEditModal = (account: any) => setForm({ account })

    const handleDeleteAccount = async () => {
        if (!selectedAccount) return
        try {
            const res = await fetch(`/api/accounts/${selectedAccount.id}`, {
                method: "DELETE",
            })
            if (res.status === 400) {
                // Account has existing transactions -> archive so movements are safely preserved
                const archiveRes = await fetch(`/api/accounts/${selectedAccount.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ archived: true, isActive: false }),
                })
                if (!archiveRes.ok) throw new Error("No se pudo archivar la cuenta")
                await queryClient.invalidateQueries({ queryKey: ["accounts"] })
                toast.info("Cuenta archivada. Tus movimientos se conservan intactos.")
                return
            }
            if (!res.ok) throw new Error("No se pudo eliminar la cuenta")
            await queryClient.invalidateQueries({ queryKey: ["accounts"] })
            toast.info("Cuenta eliminada. Tus movimientos se conservan.")
        } catch (err: any) {
            toast.error(err?.message || "Error al eliminar cuenta")
        }
    }

    const handleGroupSameBank = async () => {
        if (!selectedAccount) return
        const targetBank = (selectedAccount.bankName || selectedAccount.name || "").trim()
        const siblings = (accounts || []).filter(
            (a) =>
                a.id !== selectedAccount.id &&
                (a.bankName || "").toLowerCase() === targetBank.toLowerCase()
        )
        if (siblings.length === 0) {
            toast.info(`Solo tienes 1 cuenta de ${targetBank || "este banco"}`)
            return
        }
        try {
            await Promise.all(
                siblings.map((sib) =>
                    fetch(`/api/accounts/${sib.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            customBankName: `Maestra · ${targetBank}`,
                        }),
                    })
                )
            )
            await queryClient.invalidateQueries({ queryKey: ["accounts"] })
            toast.success(
                `${siblings.length + 1} cuentas de ${targetBank} agrupadas bajo la cuenta maestra`
            )
        } catch {
            toast.error("No se pudieron agrupar las cuentas")
        }
    }

    const currentMonthName = format(new Date(), "MMMM", { locale: es })
    const outWhole = Math.floor(globalOutflow).toLocaleString("en-US")
    const outDec = (globalOutflow % 1).toFixed(2).split(".")[1] || "00"

    if (isLoading) {
        return (
            <div className="space-y-5">
                <Skeleton className="h-64 rounded-[2rem]" />
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <Skeleton className="h-56 rounded-3xl" />
                    <Skeleton className="h-56 rounded-3xl" />
                    <Skeleton className="h-56 rounded-3xl" />
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-5 animate-in fade-in duration-300">
            {/* 1. CLEVER BRAND HERO WITH CARDS CAROUSEL (Clever Screenshot 27 & Mobile 6) */}
            <section className="rounded-[2rem] bg-primary text-primary-foreground p-5 sm:p-7 shadow-lg shadow-primary/15 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <Link
                            href="/dashboard"
                            className="lg:hidden h-9 w-9 rounded-full bg-white/16 flex items-center justify-center text-white"
                        >
                            <ArrowLeft className="h-4.5 w-4.5" />
                        </Link>
                        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                            Tarjetas
                        </h1>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="h-9 px-3.5 rounded-full bg-white text-foreground hover:bg-white/90 font-extrabold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                            <Plus className="h-4 w-4 text-primary" />
                            <span className="hidden sm:inline">Añadir tarjeta</span>
                        </button>
                        <ScopeSwitch />
                        <ModuleHelp hero />
                        <div className="bg-white text-foreground rounded-full h-9 w-9 flex items-center justify-center shadow-xs">
                            <NotificationsPopover />
                        </div>
                        <Link
                            href="/dashboard/settings"
                            className="lg:hidden h-9 w-9 rounded-full bg-white text-foreground flex items-center justify-center shadow-xs"
                        >
                            <Settings className="h-4 w-4" />
                        </Link>
                    </div>
                </div>

                {/* A la izquierda qué ver y el resumen del mes; a la derecha las tarjetas a todo el ancho */}
                <div className="flex flex-col lg:flex-row gap-4">
                    <div className="w-full lg:w-64 shrink-0 flex flex-col gap-3 lg:h-[212px] lg:py-2">
                        <div className="grid grid-cols-2 bg-black/20 p-1 rounded-full">
                            <button
                                type="button"
                                aria-pressed={modeTab === "CREDIT"}
                                onClick={() => setModeTab("CREDIT")}
                                className={cn(
                                    "py-2 px-3 rounded-full text-xs font-extrabold transition-all cursor-pointer",
                                    modeTab === "CREDIT" ? "bg-action-gradient text-white shadow-sm" : "text-white/80 hover:text-white"
                                )}
                            >
                                Crédito
                            </button>
                            <button
                                type="button"
                                aria-pressed={modeTab === "DEBIT_AND_ACCOUNTS"}
                                onClick={() => setModeTab("DEBIT_AND_ACCOUNTS")}
                                className={cn(
                                    "py-2 px-3 rounded-full text-xs font-extrabold transition-all cursor-pointer",
                                    modeTab === "DEBIT_AND_ACCOUNTS" ? "bg-action-gradient text-white shadow-sm" : "text-white/80 hover:text-white"
                                )}
                            >
                                Débito
                            </button>
                        </div>

                        <div className="flex-1 rounded-3xl bg-card text-foreground px-4 py-3 flex flex-col justify-between gap-1 shadow-md">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs text-muted-foreground font-semibold truncate">Salió en {currentMonthName}</span>
                                <div className="inline-flex bg-muted p-0.5 rounded-full text-[10px] font-black shrink-0">
                                    {currencyOptions.length > 1 && currencyOptions.map((cur) => (
                                        <button
                                            key={cur}
                                            type="button"
                                            aria-pressed={currencyFilter === cur}
                                            onClick={() => setPickedCurrency(cur)}
                                            className={cn(
                                                "px-2 py-1 rounded-full transition-colors cursor-pointer",
                                                currencyFilter === cur ? "bg-brand-gradient text-white" : "text-muted-foreground"
                                            )}
                                        >
                                            {cur}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <p className="text-3xl font-black tracking-tight tabular-nums text-primary leading-none">
                                {getCurrencySymbol(currencyFilter)}{" "}
                                {outWhole}
                                <span className="opacity-45">.{outDec}</span>
                            </p>
                            <p className="text-xs font-bold">Entró {formatMoney(globalInflow, currencyFilter)}</p>
                        </div>
                    </div>

                    <div className="flex-1 min-w-0">
                        {visibleAccounts.length === 0 ? (
                            <button
                                type="button"
                                onClick={() => setForm({ account: null })}
                                className="w-full h-full min-h-[160px] rounded-3xl border-2 border-dashed border-white/40 hover:bg-white/10 text-white font-extrabold text-sm cursor-pointer"
                            >
                                {modeTab === "CREDIT" ? "+ Agregar tarjeta de crédito" : "+ Agregar cuenta"}
                            </button>
                        ) : (
                        <CardStack
                            accounts={visibleAccounts as any}
                            allAccounts={(accounts || []) as any}
                            selectedId={selectedAccount?.id}
                            onSelect={setSelectedAccountId}
                            money={(amount, currency) => formatMoney(amount, currency)}
                        />
                        )}
                    </div>
                </div>
            </section>

            {/* 2. SELECTED CARD 3-COLUMN DETAILS (Clever Screenshot 27 & Mobile 6) */}
            {selectedAccount && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* Column 1: Este mes */}
                    <div className="lg:col-span-4 rounded-3xl bg-card border border-border/70 p-5 space-y-4 shadow-xs">
                        <div className="flex items-start justify-between">
                            <div>
                                <h2 className="text-base font-black text-foreground">Este mes</h2>
                                <p className="text-xs text-muted-foreground capitalize">
                                    {selectedAccount.name} · {currentMonthName}
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 pt-1">
                            <div>
                                <p className="text-xs text-muted-foreground flex items-center gap-1">
                                    <ArrowUpRight className="h-3.5 w-3.5 text-rose-500" />
                                    Salió
                                </p>
                                <p className="text-xl font-black tabular-nums text-foreground mt-1">
                                    {formatMoney(selectedStats.out, selectedAccount.currencyCode)}
                                </p>
                                <p className="text-[11px] text-muted-foreground mt-0.5">
                                    {selectedStats.txCount}{" "}
                                    {selectedStats.txCount === 1 ? "movimiento" : "movimientos"}
                                </p>
                            </div>

                            <div className="border-l border-border/60 pl-4">
                                <p className="text-xs text-muted-foreground flex items-center gap-1">
                                    <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-500" />
                                    Entró
                                </p>
                                <p className="text-xl font-black tabular-nums text-foreground mt-1">
                                    {formatMoney(selectedStats.in, selectedAccount.currencyCode)}
                                </p>
                                <p className="text-[11px] text-muted-foreground mt-0.5">
                                    {selectedStats.in > 0 ? "Ingresos detectados" : "Sin entradas"}
                                </p>
                            </div>
                        </div>

                        <div className="pt-3 border-t border-border/50 flex items-start gap-2 text-[11px] text-muted-foreground leading-relaxed">
                            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                            <span>
                                Kolqi ve lo que tu banco te avisa por correo: es movimiento, no tu saldo.
                            </span>
                        </div>
                    </div>

                    {/* Column 2: Quick Account Actions */}
                    <div className="lg:col-span-4 space-y-3">
                        <button
                            type="button"
                            onClick={() => openEditModal(selectedAccount)}
                            className="w-full rounded-3xl bg-card border border-border/70 p-4 flex items-center justify-between gap-3 hover:border-primary/40 transition-colors text-left shadow-xs cursor-pointer"
                        >
                            <div className="flex items-center gap-3">
                                <span className="h-10 w-10 rounded-2xl bg-sky-500/12 text-sky-600 flex items-center justify-center">
                                    <Pencil className="h-4.5 w-4.5" />
                                </span>
                                <div>
                                    <p className="text-sm font-extrabold text-foreground">
                                        Editar cuenta
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        Nombre, banco y tipo
                                    </p>
                                </div>
                            </div>
                            <span className="text-muted-foreground">›</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleGroupSameBank}
                            className="w-full rounded-3xl bg-card border border-border/70 p-4 flex items-center justify-between gap-3 hover:border-primary/40 transition-colors text-left shadow-xs cursor-pointer"
                        >
                            <div className="flex items-center gap-3">
                                <span className="h-10 w-10 rounded-2xl bg-primary/12 text-primary flex items-center justify-center">
                                    <Layers className="h-4.5 w-4.5" />
                                </span>
                                <div>
                                    <p className="text-sm font-extrabold text-foreground">
                                        Agrupar cuentas del mismo banco
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        Una cuenta maestra junta varias del mismo banco
                                    </p>
                                </div>
                            </div>
                            <span className="text-muted-foreground">›</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleDeleteAccount}
                            className="w-full rounded-3xl bg-card border border-border/70 p-4 flex items-center justify-between gap-3 hover:border-rose-500/40 transition-colors text-left shadow-xs cursor-pointer"
                        >
                            <div className="flex items-center gap-3">
                                <span className="h-10 w-10 rounded-2xl bg-rose-500/12 text-rose-500 flex items-center justify-center">
                                    <Trash2 className="h-4.5 w-4.5" />
                                </span>
                                <div>
                                    <p className="text-sm font-extrabold text-rose-600 dark:text-rose-400">
                                        Eliminar cuenta
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        Tus movimientos no se borran
                                    </p>
                                </div>
                            </div>
                            <span className="text-muted-foreground">›</span>
                        </button>
                    </div>

                    {/* Column 3: Movimientos recientes de esta tarjeta */}
                    <div className="lg:col-span-4 rounded-3xl bg-card border border-border/70 p-5 space-y-4 shadow-xs">
                        <div>
                            <h2 className="text-base font-black text-foreground">Movimientos</h2>
                            <p className="text-xs text-muted-foreground">
                                {selectedAccount.name} · lo más reciente
                            </p>
                        </div>

                        {selectedStats.recentTxs.length === 0 ? (
                            <div className="py-8 text-center text-xs text-muted-foreground">
                                Aún no hay movimientos registrados en esta tarjeta.
                            </div>
                        ) : (
                            <div className="divide-y divide-border/50">
                                {selectedStats.recentTxs.map((tx: any) => {
                                    const cat = tx.category || {}
                                    const dt = new Date(
                                        tx.transactionDate || tx.transaction_date || Date.now()
                                    )
                                    return (
                                        <div
                                            key={tx.id}
                                            className="py-3 flex items-center justify-between gap-3"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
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
                                                <div className="min-w-0">
                                                    <p className="text-xs font-extrabold text-foreground truncate">
                                                        {tx.description || "Movimiento"}
                                                    </p>
                                                    <p className="text-[11px] text-muted-foreground truncate">
                                                        {cat.name || "Apoyo a terceros"} ·{" "}
                                                        {format(dt, "d MMM", { locale: es })}
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="text-xs font-black tabular-nums text-foreground shrink-0">
                                                {formatMoney(
                                                    tx.amount,
                                                    tx.currencyCode || tx.currency_code
                                                )}
                                            </span>
                                        </div>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}

            <AccountGroups
                accounts={accounts || []}
                onOpen={(id) => {
                    const account = (accounts || []).find((a: any) => a.id === id)
                    setModeTab(account?.accountType === "CREDIT_CARD" ? "CREDIT" : "DEBIT_AND_ACCOUNTS")
                    setSelectedAccountId(id)
                    window.scrollTo({ top: 0, behavior: "smooth" })
                }}
            />

            {form && (
                <AccountFormDialog
                    key={form.account?.id || "nueva"}
                    account={form.account}
                    defaultType={modeTab === "CREDIT" ? "CREDIT_CARD" : "BANK"}
                    onClose={() => setForm(null)}
                />
            )}
        </div>
    )
}
