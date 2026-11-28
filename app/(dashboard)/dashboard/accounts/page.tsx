"use client"

import React, { useState, useMemo, useEffect } from "react"
import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import {
    Plus,
    Pencil,
    Layers,
    Trash2,
    Smartphone,
    CreditCard as CreditCardIcon,
    ArrowUpRight,
    ArrowDownLeft,
    Info,
    HelpCircle,
    Settings,
    ArrowLeft,
    X,
    Loader2,
} from "lucide-react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@/components/ui/dialog"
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
import { NotificationsPopover } from "@/components/layout/notifications-popover"
import { CategoryIcon } from "@/components/icons/category-icon"
import { useAccounts } from "@/hooks/useAccounts"
import { useTransactions } from "@/hooks/useTransactions"
import { useFormat } from "@/hooks/useFormat"
import { PERU_BANK_EMAIL_CATALOG } from "@/lib/server/bank-email-parser"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

const CARD_COLOR_SWATCHES = [
    "#009B3A",
    "#10B981",
    "#072146",
    "#334155",
    "#0284C7",
    "#1D4ED8",
    "#7C3AED",
    "#C026D3",
    "#EA580C",
    "#F59E0B",
    "#0D9488",
    "#00A99D",
    "#E11D48",
]

export default function CleverCardsAndAccountsPage() {
    const queryClient = useQueryClient()
    const { formatMoney } = useFormat()
    const { accounts, isLoading } = useAccounts()
    const { transactions } = useTransactions({})

    const [modeTab, setModeTab] = useState<"DEBIT_AND_ACCOUNTS" | "CREDIT">("DEBIT_AND_ACCOUNTS")
    const [currencyFilter, setCurrencyFilter] = useState<"PEN" | "USD">("PEN")
    const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null)

    // Add / Edit Card Modal State (Clever Screenshot 11)
    const [modalOpen, setModalOpen] = useState(false)
    const [editingId, setEditingId] = useState<string | null>(null)
    const [cardName, setCardName] = useState("")
    const [bankId, setBankId] = useState("bcp")
    const [customBankName, setCustomBankName] = useState("")
    const [accountType, setAccountType] = useState<"BANK" | "CREDIT_CARD" | "DIGITAL" | "CASH">(
        "BANK"
    )
    const [lastFour, setLastFour] = useState("")
    const [accountClass, setAccountClass] = useState("Cuenta corriente")
    const [cardColor, setCardColor] = useState(CARD_COLOR_SWATCHES[0])
    const [saving, setSaving] = useState(false)

    const visibleAccounts = useMemo(() => {
        const list = accounts || []
        if (modeTab === "CREDIT") {
            const creds = list.filter((a) => a.accountType === "CREDIT_CARD")
            return creds.length > 0 ? creds : list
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

        for (const t of transactions || []) {
            const cur = (t.currencyCode || t.currency_code || "PEN").toUpperCase()
            const amt = Math.abs(Number(t.amount || 0))
            const type = t.transactionType || t.transaction_type
            const accId = t.accountId || t.account_id

            if (cur === currencyFilter) {
                if (type === "EXPENSE") totalOut += amt
                else if (type === "INCOME") totalIn += amt
            }

            if (accId && statsMap.has(accId)) {
                const entry = statsMap.get(accId)!
                if (type === "EXPENSE") entry.out += amt
                else if (type === "INCOME") entry.in += amt
                entry.txCount += 1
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
    }, [accounts, transactions, currencyFilter])

    const selectedStats = selectedAccount
        ? perAccountStats.get(selectedAccount.id) || {
              out: 0,
              in: 0,
              txCount: 0,
              recentTxs: [],
          }
        : { out: 0, in: 0, txCount: 0, recentTxs: [] }

    const openCreateModal = () => {
        setEditingId(null)
        setCardName("")
        setBankId("bcp")
        setCustomBankName("")
        setAccountType(modeTab === "CREDIT" ? "CREDIT_CARD" : "BANK")
        setLastFour("")
        setCardColor(CARD_COLOR_SWATCHES[0])
        setModalOpen(true)
    }

    const openEditModal = (acc: any) => {
        setEditingId(acc.id)
        setCardName(acc.name || "")
        setCustomBankName(acc.bankName || "")
        setAccountType(acc.accountType || "BANK")
        setLastFour(acc.lastFourDigits || "")
        setCardColor(acc.color || CARD_COLOR_SWATCHES[0])
        setModalOpen(true)
    }

    const handleSaveCard = async () => {
        const bankObj = PERU_BANK_EMAIL_CATALOG.find((b) => b.id === bankId)
        const finalName =
            cardName.trim() ||
            customBankName.trim() ||
            bankObj?.shortName ||
            "Mi Tarjeta"

        setSaving(true)
        try {
            const url = editingId ? `/api/accounts/${editingId}` : "/api/accounts"
            const method = editingId ? "PATCH" : "POST"
            const cleanDigits = lastFour.replace(/\D/g, "").slice(0, 4)
            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: finalName,
                    type: accountType,
                    accountType,
                    currency: currencyFilter,
                    currencyCode: currencyFilter,
                    balance: 0,
                    bankName: customBankName.trim() || bankObj?.name || finalName,
                    ...(cleanDigits ? { lastFourDigits: cleanDigits } : {}),
                    color: cardColor,
                    icon: accountType === "DIGITAL" ? "smartphone" : "credit-card",
                }),
            })
            if (!res.ok) throw new Error("No se pudo guardar la tarjeta o cuenta")
            await queryClient.invalidateQueries({ queryKey: ["accounts"] })
            toast.success(editingId ? "Cuenta actualizada" : "Tarjeta o cuenta añadida")
            setModalOpen(false)
        } catch (err: any) {
            toast.error(err?.message || "Error al guardar")
        } finally {
            setSaving(false)
        }
    }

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
                <div className="flex items-center justify-between gap-3">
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
                        <Link
                            href="/dashboard/lumio-ai"
                            className="h-9 w-9 rounded-full bg-white text-foreground flex items-center justify-center shadow-xs"
                        >
                            <HelpCircle className="h-4 w-4" />
                        </Link>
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

                {/* Main Hero Content: Summary Left + Horizontal Cards Carousel Right */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                    {/* Left Control & Outflow Summary Box */}
                    <div className="lg:col-span-4 flex flex-col justify-between gap-3">
                        {/* Segmented Pill: Crédito | Débito y cuentas */}
                        <div className="grid grid-cols-2 bg-black/20 p-1 rounded-full">
                            <button
                                type="button"
                                onClick={() => setModeTab("CREDIT")}
                                className={cn(
                                    "py-2 px-3 rounded-full text-xs font-extrabold transition-all cursor-pointer",
                                    modeTab === "CREDIT"
                                        ? "bg-white text-foreground shadow-xs"
                                        : "text-white/80 hover:text-white"
                                )}
                            >
                                Crédito
                            </button>
                            <button
                                type="button"
                                onClick={() => setModeTab("DEBIT_AND_ACCOUNTS")}
                                className={cn(
                                    "py-2 px-3 rounded-full text-xs font-extrabold transition-all cursor-pointer",
                                    modeTab === "DEBIT_AND_ACCOUNTS"
                                        ? "bg-white text-foreground shadow-xs"
                                        : "text-white/80 hover:text-white"
                                )}
                            >
                                Débito y cuentas
                            </button>
                        </div>

                        {/* White Outflow Summary Card */}
                        <div className="flex-1 rounded-3xl bg-card text-foreground p-5 flex flex-col justify-between shadow-md">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs text-muted-foreground font-semibold truncate">
                                    Salió de tus cuentas en {currentMonthName}
                                </span>
                                <div className="inline-flex bg-muted p-0.5 rounded-full text-[10px] font-black shrink-0">
                                    {(["PEN", "USD"] as const).map((cur) => (
                                        <button
                                            key={cur}
                                            type="button"
                                            onClick={() => setCurrencyFilter(cur)}
                                            className={cn(
                                                "px-2.5 py-1 rounded-full transition-colors cursor-pointer",
                                                currencyFilter === cur
                                                    ? "bg-card text-foreground shadow-2xs"
                                                    : "text-muted-foreground"
                                            )}
                                        >
                                            {cur}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="my-2">
                                <p className="text-3xl font-black tracking-tight tabular-nums text-primary leading-none">
                                    {currencyFilter === "USD" ? "USD " : "S/ "}
                                    {outWhole}
                                    <span className="opacity-45">.{outDec}</span>
                                </p>
                            </div>

                            <p className="text-xs font-bold text-foreground">
                                Entró {formatMoney(globalInflow, currencyFilter)}
                            </p>
                        </div>
                    </div>

                    {/* Right Horizontal Visual Cards Carousel */}
                    <div className="lg:col-span-8 flex items-stretch gap-3.5 overflow-x-auto pb-1 no-scrollbar">
                        {visibleAccounts.map((acc) => {
                            const accStats = perAccountStats.get(acc.id) || {
                                out: 0,
                                in: 0,
                                txCount: 0,
                            }
                            const isSelected = selectedAccount?.id === acc.id
                            const isWallet =
                                acc.accountType === "DIGITAL" ||
                                /yape|plin/i.test(acc.name || "")

                            return (
                                <button
                                    key={acc.id}
                                    type="button"
                                    onClick={() => setSelectedAccountId(acc.id)}
                                    className={cn(
                                        "min-w-[240px] sm:min-w-[260px] rounded-3xl p-5 text-left text-white flex flex-col justify-between relative overflow-hidden transition-all shrink-0 cursor-pointer",
                                        isSelected
                                            ? "ring-4 ring-white shadow-xl scale-[1.01]"
                                            : "opacity-90 hover:opacity-100"
                                    )}
                                    style={{
                                        background: `linear-gradient(135deg, ${acc.color || "#009B3A"} 0%, color-mix(in oklab, ${acc.color || "#009B3A"} 65%, black) 100%)`,
                                    }}
                                >
                                    <div>
                                        <p className="text-base font-black text-white truncate">
                                            {acc.name}
                                        </p>
                                        <p className="text-[10px] font-bold uppercase tracking-wider text-white/80">
                                            {isWallet
                                                ? "BILLETERA"
                                                : acc.accountType === "CREDIT_CARD"
                                                  ? "TARJETA DE CRÉDITO"
                                                  : "CUENTA BANCARIA"}
                                        </p>
                                    </div>

                                    <div className="my-4">
                                        <p className="text-[10px] font-bold uppercase tracking-wider text-white/80">
                                            SALIÓ EN {currentMonthName.toUpperCase()}
                                        </p>
                                        <p className="text-2xl font-black tabular-nums text-white mt-0.5">
                                            {formatMoney(accStats.out, acc.currencyCode)}
                                        </p>
                                    </div>

                                    <div className="flex items-center justify-between text-xs text-white/90 font-bold">
                                        <span>
                                            {acc.lastFourDigits
                                                ? `•••• ${acc.lastFourDigits}`
                                                : ""}
                                        </span>
                                        {isWallet ? (
                                            <Smartphone className="h-4 w-4 text-white/80" />
                                        ) : (
                                            <CreditCardIcon className="h-4 w-4 text-white/80" />
                                        )}
                                    </div>
                                </button>
                            )
                        })}

                        {/* Add New Card Tile */}
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="min-w-[200px] rounded-3xl border-2 border-dashed border-white/35 hover:border-white/70 hover:bg-white/10 p-5 flex flex-col items-center justify-center gap-2 text-white transition-all shrink-0 cursor-pointer"
                        >
                            <span className="h-11 w-11 rounded-full bg-white/20 flex items-center justify-center">
                                <Plus className="h-5 w-5" />
                            </span>
                            <span className="text-xs font-extrabold">Añadir tarjeta o cuenta</span>
                        </button>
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
                            <button
                                type="button"
                                onClick={() => openEditModal(selectedAccount)}
                                className="h-8 w-8 rounded-full bg-muted/60 hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                                <Pencil className="h-3.5 w-3.5" />
                            </button>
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
                                Lumio ve lo que tu banco te avisa por correo: es movimiento, no tu saldo.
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
                                <span className="h-10 w-10 rounded-2xl bg-purple-500/12 text-purple-600 flex items-center justify-center">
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

            {/* MODAL: Añadir tarjeta o cuenta (Clever Screenshot 11) */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent
                    showCloseButton={false}
                    className="sm:max-w-[740px] p-0 overflow-hidden rounded-[2rem] border border-border/70 shadow-2xl"
                >
                    <div className="grid grid-cols-1 md:grid-cols-12 p-6 gap-6">
                        {/* Left Column: Live Visual Card Preview + 13 Color Swatches */}
                        <div className="md:col-span-5 space-y-4">
                            <div
                                className="h-44 rounded-3xl p-5 text-white flex flex-col justify-between shadow-lg transition-colors"
                                style={{
                                    background: `linear-gradient(135deg, ${cardColor} 0%, color-mix(in oklab, ${cardColor} 65%, black) 100%)`,
                                }}
                            >
                                <div className="flex justify-between items-start">
                                    <span className="h-7 w-10 rounded-lg bg-white/25" />
                                </div>
                                <div>
                                    <p className="text-sm font-black truncate">
                                        {cardName.trim() || "Tu tarjeta"}
                                    </p>
                                    <div className="flex items-center justify-between text-xs text-white/85 font-bold mt-1">
                                        <span>
                                            •••• {lastFour.trim() ? lastFour.trim() : "••••"}
                                        </span>
                                        <CreditCardIcon className="h-4 w-4" />
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    COLOR
                                </label>
                                <div className="grid grid-cols-6 gap-2">
                                    {CARD_COLOR_SWATCHES.map((hex) => (
                                        <button
                                            key={hex}
                                            type="button"
                                            onClick={() => setCardColor(hex)}
                                            className={cn(
                                                "h-8 w-8 rounded-full transition-transform cursor-pointer",
                                                cardColor === hex &&
                                                    "ring-2 ring-offset-2 ring-foreground scale-110"
                                            )}
                                            style={{ backgroundColor: hex }}
                                        />
                                    ))}
                                </div>
                                <p className="text-[11px] text-muted-foreground">
                                    Sin elegir ninguno usamos el color de tu banco.
                                </p>
                            </div>
                        </div>

                        {/* Right Column: Card Form Fields */}
                        <div className="md:col-span-7 space-y-4">
                            <div className="flex items-start justify-between">
                                <div>
                                    <DialogTitle className="text-xl font-black text-foreground">
                                        {editingId
                                            ? "Editar tarjeta o cuenta"
                                            : "Añadir tarjeta o cuenta"}
                                    </DialogTitle>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        Clasifica el registro para que tus movimientos queden en el lugar correcto.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setModalOpen(false)}
                                    className="h-8 w-8 rounded-full bg-muted/70 flex items-center justify-center text-muted-foreground cursor-pointer"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>

                            <div className="space-y-1">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    NOMBRE
                                </label>
                                <Input
                                    value={cardName}
                                    onChange={(e) => setCardName(e.target.value)}
                                    placeholder="Ej: Visa de viajes"
                                    className="h-10 rounded-xl text-xs"
                                />
                                <p className="text-[10px] text-muted-foreground">
                                    Como tú la llamas. Puedes cambiarlo cuando quieras.
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                        BANCO
                                    </label>
                                    <Select
                                        value={bankId}
                                        onValueChange={(v) => {
                                            setBankId(v)
                                            const b = PERU_BANK_EMAIL_CATALOG.find(
                                                (item) => item.id === v
                                            )
                                            if (b) setCardColor(b.color)
                                        }}
                                    >
                                        <SelectTrigger className="h-10 rounded-xl text-xs">
                                            <SelectValue placeholder="Elige tu banco" />
                                        </SelectTrigger>
                                        <SelectContent className="rounded-xl">
                                            {PERU_BANK_EMAIL_CATALOG.map((b) => (
                                                <SelectItem key={b.id} value={b.id}>
                                                    {b.name}
                                                </SelectItem>
                                            ))}
                                            <SelectItem value="other">Otro banco</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                        TIPO
                                    </label>
                                    <Select
                                        value={accountType}
                                        onValueChange={(v: any) => setAccountType(v)}
                                    >
                                        <SelectTrigger className="h-10 rounded-xl text-xs">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="rounded-xl">
                                            <SelectItem value="BANK">Cuenta bancaria</SelectItem>
                                            <SelectItem value="CREDIT_CARD">
                                                Tarjeta de crédito
                                            </SelectItem>
                                            <SelectItem value="DIGITAL">
                                                Billetera digital
                                            </SelectItem>
                                            <SelectItem value="CASH">Efectivo</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    NOMBRE DEL BANCO
                                </label>
                                <Input
                                    value={customBankName}
                                    onChange={(e) => setCustomBankName(e.target.value)}
                                    placeholder="Banco Ejemplo"
                                    className="h-10 rounded-xl text-xs"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                        ÚLTIMOS DÍGITOS
                                    </label>
                                    <Input
                                        maxLength={4}
                                        value={lastFour}
                                        onChange={(e) => setLastFour(e.target.value)}
                                        placeholder="4156"
                                        className="h-10 rounded-xl text-xs font-mono"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                        CLASE DE CUENTA
                                    </label>
                                    <Select
                                        value={accountClass}
                                        onValueChange={setAccountClass}
                                    >
                                        <SelectTrigger className="h-10 rounded-xl text-xs">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="rounded-xl">
                                            <SelectItem value="Cuenta corriente">
                                                Cuenta corriente
                                            </SelectItem>
                                            <SelectItem value="Cuenta de ahorros">
                                                Cuenta de ahorros
                                            </SelectItem>
                                            <SelectItem value="Cuenta sueldo">
                                                Cuenta sueldo
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-2.5 pt-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setModalOpen(false)}
                                    className="rounded-full font-bold text-xs px-5"
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    type="button"
                                    disabled={saving}
                                    onClick={handleSaveCard}
                                    className="rounded-full font-extrabold text-xs px-6 bg-primary text-primary-foreground"
                                >
                                    {saving ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        "Guardar"
                                    )}
                                </Button>
                            </div>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
