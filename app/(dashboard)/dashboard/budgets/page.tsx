"use client"

import React, { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import {
    Plus,
    User,
    Building2,
    HelpCircle,
    Sigma,
    Repeat,
    Trash2,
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
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { NotificationsPopover } from "@/components/layout/notifications-popover"
import { useAccounts } from "@/hooks/useAccounts"
import { useCategories } from "@/hooks/useCategories"
import { useFormat } from "@/hooks/useFormat"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

const QUICK_CATEGORY_CHIPS = [
    "Vivienda",
    "Auto y movilidad",
    "Supermercado",
    "Restaurantes",
    "Delivery",
    "Comida y bebidas",
    "Salidas y entretenimiento",
    "Ropa",
]

export default function CleverBudgetsPage() {
    const { formatMoney } = useFormat()
    const { accounts } = useAccounts()
    const { expense: expenseCategories } = useCategories()

    const [profileTab, setProfileTab] = useState<"PERSONAL" | "BUSINESS">("PERSONAL")
    const [budgets, setBudgets] = useState<any[]>([])
    const [isLoading, setIsLoading] = useState(true)

    // Modal state: "Presupuesto del mes" (Clever Screenshot 26)
    const [modalOpen, setModalOpen] = useState(false)
    const [modalCurrency, setModalCurrency] = useState<"PEN" | "USD">("PEN")
    const [modalTitle, setModalTitle] = useState("Presupuesto del mes")
    const [modalScopeCategory, setModalScopeCategory] = useState<string | null>(null)
    const [modalAmount, setModalAmount] = useState("")
    const [dynamicBudget, setDynamicBudget] = useState(false)
    const [autoRenew, setAutoRenew] = useState(true)
    const [saving, setSaving] = useState(false)

    const fetchBudgets = useCallback(async () => {
        try {
            const res = await fetch("/api/budgets")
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

    const openBudgetModal = (opts: {
        currency: "PEN" | "USD"
        title?: string
        categoryName?: string | null
    }) => {
        setModalCurrency(opts.currency)
        setModalTitle(opts.title || "Presupuesto del mes")
        setModalScopeCategory(opts.categoryName || null)
        setModalAmount("")
        setModalOpen(true)
    }

    const handleCreateBudget = async () => {
        const amt = parseFloat(modalAmount)
        if (!Number.isFinite(amt) || amt <= 0) {
            toast.error("Ingresa un monto mayor a 0")
            return
        }
        setSaving(true)
        try {
            const now = new Date()
            const matchedCat = modalScopeCategory
                ? (expenseCategories || []).find((c: any) =>
                      c.name.toLowerCase().includes(modalScopeCategory.toLowerCase())
                  )
                : null

            const res = await fetch("/api/budgets", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: modalScopeCategory
                        ? `Tope: ${modalScopeCategory}`
                        : `Presupuesto ${modalCurrency} (${profileTab === "BUSINESS" ? "Empresa" : "Personal"})`,
                    amount: amt,
                    type: "EXPENSE",
                    period: "MONTHLY",
                    currencyCode: modalCurrency,
                    budgetYear: now.getFullYear(),
                    budgetMonth: now.getMonth() + 1,
                    budgetScope: matchedCat ? "CATEGORY" : "GLOBAL",
                    includeCategories: matchedCat ? [matchedCat.id] : [],
                    includeTags: [
                        profileTab === "BUSINESS" ? "Empresa" : "Personal",
                        ...(dynamicBudget ? ["DYNAMIC_BUDGET"] : []),
                        ...(autoRenew ? ["AUTO_RENEW"] : []),
                    ],
                    isActive: true,
                }),
            })
            if (!res.ok) throw new Error("No se pudo crear el presupuesto")
            toast.success("Presupuesto guardado")
            setModalOpen(false)
            await fetchBudgets()
        } catch (err: any) {
            toast.error(err?.message || "Error al crear presupuesto")
        } finally {
            setSaving(false)
        }
    }

    const handleDeleteBudget = async (id: string) => {
        setBudgets((prev) => prev.filter((b) => b.id !== id))
        await fetch(`/api/budgets/${id}`, { method: "DELETE" })
        toast.info("Presupuesto eliminado")
    }

    const currentMonthName = format(new Date(), "MMMM", { locale: es })
    const penBudget = budgets.find((b) => (b.currencyCode || "PEN") === "PEN")
    const usdBudget = budgets.find((b) => b.currencyCode === "USD")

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
                        {/* Personal | Empresa Segmented Pill */}
                        <div className="inline-flex bg-black/20 p-1 rounded-full">
                            <button
                                type="button"
                                onClick={() => setProfileTab("PERSONAL")}
                                className={cn(
                                    "px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer",
                                    profileTab === "PERSONAL"
                                        ? "bg-white text-foreground shadow-xs"
                                        : "text-white/80 hover:text-white"
                                )}
                            >
                                <User className="h-3.5 w-3.5" />
                                Personal
                            </button>
                            <button
                                type="button"
                                onClick={() => setProfileTab("BUSINESS")}
                                className={cn(
                                    "px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer",
                                    profileTab === "BUSINESS"
                                        ? "bg-white text-foreground shadow-xs"
                                        : "text-white/80 hover:text-white"
                                )}
                            >
                                <Building2 className="h-3.5 w-3.5" />
                                Empresa
                            </button>
                        </div>

                        <Link
                            href="/dashboard/lumio-ai"
                            className="h-9 w-9 rounded-full bg-white text-foreground flex items-center justify-center shadow-xs"
                        >
                            <HelpCircle className="h-4 w-4" />
                        </Link>
                        <div className="bg-white text-foreground rounded-full h-9 w-9 flex items-center justify-center shadow-xs">
                            <NotificationsPopover />
                        </div>
                    </div>
                </div>

                {/* 3 Hero Cards: Presupuesto en soles | Presupuesto en dólares | Habilitar moneda */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    {/* Presupuesto en soles */}
                    <div className="md:col-span-5 rounded-3xl bg-white/12 border border-white/20 p-5 flex flex-col justify-between gap-4 backdrop-blur-md">
                        {penBudget ? (
                            <>
                                <div className="flex items-start justify-between">
                                    <div>
                                        <p className="text-sm font-black text-white">
                                            Presupuesto en soles
                                        </p>
                                        <p className="text-2xl font-black tabular-nums text-white mt-1">
                                            {formatMoney(penBudget.amount, "PEN")}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteBudget(penBudget.id)}
                                        className="h-8 w-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </div>
                                <div className="space-y-1.5">
                                    <div className="h-2 w-full rounded-full bg-white/20 overflow-hidden">
                                        <div
                                            className="h-full rounded-full bg-white"
                                            style={{
                                                width: `${Math.min(100, penBudget.stats?.percentage || 0)}%`,
                                            }}
                                        />
                                    </div>
                                    <p className="text-xs text-white/85 font-semibold">
                                        Gastado:{" "}
                                        {formatMoney(penBudget.stats?.spent || 0, "PEN")} (
                                        {Math.round(penBudget.stats?.percentage || 0)}%)
                                    </p>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="space-y-1">
                                    <h2 className="text-base font-black text-white">
                                        Presupuesto en soles
                                    </h2>
                                    <p className="text-xs text-white/80 leading-relaxed">
                                        Aún no tienes un presupuesto en soles para {currentMonthName}. Define cuánto quieres gastar y mira cada día cuánto te queda.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => openBudgetModal({ currency: "PEN" })}
                                    className="w-full py-3 rounded-full bg-white text-primary font-black text-xs shadow-sm hover:bg-white/95 transition-colors cursor-pointer"
                                >
                                    Crear presupuesto
                                </button>
                            </>
                        )}
                    </div>

                    {/* Presupuesto en dólares */}
                    <div className="md:col-span-5 rounded-3xl bg-white/12 border border-white/20 p-5 flex flex-col justify-between gap-4 backdrop-blur-md">
                        {usdBudget ? (
                            <>
                                <div className="flex items-start justify-between">
                                    <div>
                                        <p className="text-sm font-black text-white">
                                            Presupuesto en dólares
                                        </p>
                                        <p className="text-2xl font-black tabular-nums text-white mt-1">
                                            {formatMoney(usdBudget.amount, "USD")}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteBudget(usdBudget.id)}
                                        className="h-8 w-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </div>
                                <p className="text-xs text-white/85 font-semibold">
                                    Gastado: {formatMoney(usdBudget.stats?.spent || 0, "USD")}
                                </p>
                            </>
                        ) : (
                            <>
                                <div className="space-y-1">
                                    <h2 className="text-base font-black text-white">
                                        Presupuesto en dólares
                                    </h2>
                                    <p className="text-xs text-white/80 leading-relaxed">
                                        Aún no tienes un presupuesto en dólares para {currentMonthName}. Define cuánto quieres gastar y mira cada día cuánto te queda.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => openBudgetModal({ currency: "USD" })}
                                    className="w-full py-3 rounded-full bg-white text-primary font-black text-xs shadow-sm hover:bg-white/95 transition-colors cursor-pointer"
                                >
                                    Crear presupuesto
                                </button>
                            </>
                        )}
                    </div>

                    {/* Habilitar moneda */}
                    <div className="md:col-span-2">
                        <button
                            type="button"
                            onClick={() => openBudgetModal({ currency: "PEN" })}
                            className="w-full h-full min-h-[140px] rounded-3xl border-2 border-dashed border-white/35 hover:border-white/70 hover:bg-white/10 p-4 flex flex-col items-center justify-center gap-2 transition-all cursor-pointer"
                        >
                            <span className="h-10 w-10 rounded-full bg-white/20 flex items-center justify-center text-white">
                                <Plus className="h-5 w-5" />
                            </span>
                            <span className="text-xs font-extrabold text-white">
                                Habilitar moneda
                            </span>
                        </button>
                    </div>
                </div>
            </section>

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
                            {QUICK_CATEGORY_CHIPS.map((catName) => (
                                <button
                                    key={catName}
                                    type="button"
                                    onClick={() =>
                                        openBudgetModal({
                                            currency: "PEN",
                                            title: `Tope para ${catName}`,
                                            categoryName: catName,
                                        })
                                    }
                                    className="px-3.5 py-2 rounded-full border border-dashed border-border hover:border-primary hover:bg-primary/5 text-xs font-bold text-foreground transition-colors cursor-pointer"
                                >
                                    + {catName}
                                </button>
                            ))}
                            <Link
                                href="/dashboard/settings/categories"
                                className="px-3 py-2 text-xs font-extrabold text-primary hover:underline"
                            >
                                +17 más
                            </Link>
                        </div>
                    </div>

                    {budgets.length > 0 && (
                        <div className="pt-3 border-t border-border/50 space-y-2.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                TOPES ACTIVOS
                            </p>
                            {budgets.map((b) => (
                                <div
                                    key={b.id}
                                    className="p-3.5 rounded-2xl bg-muted/35 flex items-center justify-between gap-3"
                                >
                                    <div>
                                        <p className="text-xs font-extrabold text-foreground">
                                            {b.name}
                                        </p>
                                        <p className="text-[11px] text-muted-foreground">
                                            Gastado:{" "}
                                            {formatMoney(b.stats?.spent || 0, b.currencyCode)} de{" "}
                                            {formatMoney(b.amount, b.currencyCode)}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteBudget(b.id)}
                                        className="h-8 w-8 rounded-full hover:bg-rose-500/10 text-muted-foreground hover:text-rose-500 flex items-center justify-center cursor-pointer"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            ))}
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
                                {accounts.map((acc) => (
                                    <button
                                        key={acc.id}
                                        type="button"
                                        onClick={() =>
                                            openBudgetModal({
                                                currency:
                                                    acc.currencyCode === "USD" ? "USD" : "PEN",
                                                title: `Tope para ${acc.name}`,
                                                categoryName: acc.name,
                                            })
                                        }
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

            {/* MODAL: Presupuesto del mes (Clever Screenshot 26) */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent
                    showCloseButton={false}
                    className="sm:max-w-[440px] p-6 rounded-[2rem] border border-border/70 shadow-2xl space-y-5"
                >
                    <div className="flex items-start justify-between">
                        <div>
                            <DialogTitle className="text-xl font-black text-foreground">
                                {modalTitle}
                            </DialogTitle>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Cuánto quieres gastar en total este mes.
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

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-muted-foreground">
                            Monto del mes
                        </label>
                        <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-black text-muted-foreground">
                                {modalCurrency === "USD" ? "USD" : "S/"}
                            </span>
                            <Input
                                type="number"
                                step="0.01"
                                value={modalAmount}
                                onChange={(e) => setModalAmount(e.target.value)}
                                placeholder="0.00"
                                className="h-14 pl-14 rounded-2xl text-xl font-black"
                                autoFocus
                            />
                        </div>
                    </div>

                    <div className="space-y-3 pt-1">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <span className="h-9 w-9 rounded-full bg-sky-500/12 text-sky-600 flex items-center justify-center shrink-0">
                                    <Sigma className="h-4.5 w-4.5" />
                                </span>
                                <div>
                                    <p className="text-xs font-extrabold text-foreground">
                                        Presupuesto dinámico
                                    </p>
                                    <p className="text-[11px] text-muted-foreground">
                                        El total pasa a ser la suma de tus topes por categoría y tarjeta.
                                    </p>
                                </div>
                            </div>
                            <Switch
                                checked={dynamicBudget}
                                onCheckedChange={setDynamicBudget}
                            />
                        </div>

                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <span className="h-9 w-9 rounded-full bg-emerald-500/12 text-emerald-600 flex items-center justify-center shrink-0">
                                    <Repeat className="h-4.5 w-4.5" />
                                </span>
                                <div>
                                    <p className="text-xs font-extrabold text-foreground">
                                        Renovar cada mes
                                    </p>
                                    <p className="text-[11px] text-muted-foreground">
                                        Se copia solo al siguiente mes.
                                    </p>
                                </div>
                            </div>
                            <Switch checked={autoRenew} onCheckedChange={setAutoRenew} />
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5 pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setModalOpen(false)}
                            className="rounded-full font-bold text-xs px-5 h-11"
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            disabled={saving}
                            onClick={handleCreateBudget}
                            className="flex-1 rounded-full font-extrabold text-xs h-11 bg-primary text-primary-foreground shadow-md shadow-primary/20"
                        >
                            {saving ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                "Crear presupuesto"
                            )}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
