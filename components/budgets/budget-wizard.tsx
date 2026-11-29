"use client"

import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { ArrowLeft, CalendarRange, Check, ChevronRight, Loader2, Plus, Repeat, Sigma, Tags, Wallet } from "lucide-react"
import { toast } from "sonner"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { CategoryBadge } from "@/components/transactions/category-field"
import { EnableCurrencyDialog } from "@/components/currency/enable-currency-dialog"
import { useAccounts } from "@/hooks/useAccounts"
import { useCategories } from "@/hooks/useCategories"
import { useEnabledCurrencies } from "@/hooks/useEnabledCurrencies"
import { useFormat } from "@/hooks/useFormat"
import { useScope } from "@/hooks/useScope"
import { getCurrencySymbol } from "@/lib/currencies"
import {
    BUDGET_TARGETS,
    amountIdeas,
    dailyAllowance,
    suggestedName,
    targetOf,
    type BudgetTarget,
    type MonthSpent,
} from "@/lib/budget-wizard"
import { cn } from "@/lib/utils"

export interface BudgetPreset {
    currency?: string
    categoryId?: string
    accountId?: string
}

const TARGET_ICONS = { ALL: CalendarRange, CATEGORY: Tags, ACCOUNT: Wallet }

/** Asistente de presupuesto: qué controlar, cuánto y revisar. Sirve también para editar. */
export function BudgetWizard({
    open,
    onClose,
    onSaved,
    budget,
    preset,
}: {
    open: boolean
    onClose: () => void
    onSaved: () => void
    budget?: any | null
    preset?: BudgetPreset
}) {
    const { formatMoney } = useFormat()
    const { accounts } = useAccounts()
    const { expense: categories } = useCategories()
    const { base, enabled } = useEnabledCurrencies()
    const { scope } = useScope()

    const [step, setStep] = useState(0)
    const [target, setTarget] = useState<BudgetTarget>("ALL")
    const [categoryIds, setCategoryIds] = useState<string[]>([])
    const [accountIds, setAccountIds] = useState<string[]>([])
    const [currency, setCurrency] = useState("PEN")
    const [amount, setAmount] = useState("")
    const [name, setName] = useState("")
    const [autoRenew, setAutoRenew] = useState(true)
    const [dynamic, setDynamic] = useState(false)
    const [saving, setSaving] = useState(false)
    const [currencyDialog, setCurrencyDialog] = useState(false)

    useEffect(() => {
        if (!open) return
        const initial: BudgetTarget = budget
            ? targetOf(budget)
            : preset?.accountId ? "ACCOUNT" : preset?.categoryId ? "CATEGORY" : "ALL"
        setTarget(initial)
        setCategoryIds(budget?.includeCategories || (preset?.categoryId ? [preset.categoryId] : []))
        setAccountIds(budget?.accountIds || (preset?.accountId ? [preset.accountId] : []))
        setCurrency(budget?.currencyCode || preset?.currency || base)
        setAmount(budget ? String(budget.amount) : "")
        setName(budget?.name || "")
        setAutoRenew(budget ? budget.autoRenew : true)
        setDynamic(Boolean(budget?.isDynamic))
        // Si ya se sabe qué controlar, se va directo al monto
        setStep(budget || preset?.categoryId || preset?.accountId ? 1 : 0)
    }, [open, budget, preset, base])

    const now = new Date()
    const year = budget?.budgetYear || now.getFullYear()
    const month = budget?.budgetMonth || now.getMonth() + 1
    const selectedCategories = target === "CATEGORY" ? categoryIds : []
    const selectedAccounts = target === "ACCOUNT" ? accountIds : []
    const labels =
        target === "CATEGORY"
            ? categories.filter((c: any) => categoryIds.includes(c.id)).map((c: any) => c.name)
            : accounts.filter((a: any) => selectedAccounts.includes(a.id)).map((a: any) => a.name)
    const finalName = name.trim() || suggestedName(target, labels, currency, scope === "BUSINESS")
    const value = Number(amount) || 0

    const history = useQuery({
        queryKey: ["budgets", "history", year, month, currency, scope, selectedCategories, selectedAccounts],
        queryFn: async (): Promise<{ current: MonthSpent; previous: MonthSpent[] }> => {
            const query = new URLSearchParams({
                year: String(year),
                month: String(month),
                currency,
                profileScope: scope,
                categories: selectedCategories.join(","),
                accounts: selectedAccounts.join(","),
            })
            const res = await fetch(`/api/budgets/history?${query}`)
            if (!res.ok) throw new Error("Sin historial")
            return res.json()
        },
        enabled: open && step > 0,
    })
    const spent = history.data?.current.spent || 0
    const previous = history.data?.previous || []
    const ideas = amountIdeas(previous)
    const highest = Math.max(1, value, ...previous.map((item) => item.spent), spent)
    const daily = dailyAllowance(value, spent, year, month)

    const canContinue =
        step === 0
            ? target === "ALL" || (target === "CATEGORY" ? categoryIds.length > 0 : accountIds.length > 0)
            : value > 0

    const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

    const save = async () => {
        setSaving(true)
        try {
            const res = await fetch(budget ? `/api/budgets/${budget.id}` : "/api/budgets", {
                method: budget ? "PUT" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    // Las reglas avanzadas que ya tenga se conservan
                    ...budget,
                    name: finalName,
                    amount: value,
                    type: budget?.type || "EXPENSE",
                    currencyCode: currency,
                    profileScope: scope,
                    budgetYear: year,
                    budgetMonth: month,
                    budgetScope: target === "ACCOUNT" ? "ACCOUNT" : "GLOBAL",
                    accountIds: selectedAccounts,
                    includeCategories: selectedCategories,
                    isDynamic: target === "ALL" && dynamic,
                    autoRenew,
                }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || "No se pudo guardar el presupuesto")
            toast.success(budget ? "Presupuesto actualizado" : "Presupuesto creado")
            onSaved()
            onClose()
        } catch (error: any) {
            toast.error(error.message)
        } finally {
            setSaving(false)
        }
    }

    const titles = ["¿Qué quieres controlar?", "¿Cuánto como máximo?", "Revisa y listo"]
    const monthName = (item: MonthSpent) => format(new Date(item.year, item.month - 1, 1), "MMM", { locale: es })

    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-[2rem] p-0 sm:max-w-[500px]">
                <div className="space-y-3 border-b border-border/60 px-6 pb-4 pt-6">
                    <div className="flex gap-1.5">
                        {titles.map((title, index) => (
                            <span
                                key={title}
                                className={cn("h-1.5 flex-1 rounded-full transition-colors", index <= step ? "bg-primary bg-brand-gradient" : "bg-muted")}
                            />
                        ))}
                    </div>
                    <DialogTitle className="text-xl font-black text-foreground">{titles[step]}</DialogTitle>
                    <DialogDescription className="text-xs">
                        {budget ? "Editando" : "Presupuesto"} de {format(new Date(year, month - 1, 1), "MMMM yyyy", { locale: es })}
                        {scope === "BUSINESS" ? " · Empresa" : ""}
                    </DialogDescription>
                </div>

                <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                    {step === 0 && (
                        <>
                            <div className="space-y-2">
                                {BUDGET_TARGETS.map((option) => {
                                    const Icon = TARGET_ICONS[option.id]
                                    const active = target === option.id
                                    return (
                                        <button
                                            key={option.id}
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() => setTarget(option.id)}
                                            className={cn(
                                                "flex w-full items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition-all",
                                                active ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"
                                            )}
                                        >
                                            <span className={cn("flex h-11 w-11 items-center justify-center rounded-full", active ? "bg-primary bg-brand-gradient text-white" : "bg-muted text-muted-foreground")}>
                                                <Icon className="h-5 w-5" />
                                            </span>
                                            <span className="flex-1">
                                                <span className="block text-sm font-extrabold text-foreground">{option.title}</span>
                                                <span className="block text-xs text-muted-foreground">{option.detail}</span>
                                            </span>
                                            {active && <Check className="h-5 w-5 text-primary" />}
                                        </button>
                                    )
                                })}
                            </div>

                            {target === "CATEGORY" && (
                                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                                    {categories.map((category: any) => {
                                        const active = categoryIds.includes(category.id)
                                        return (
                                            <button
                                                key={category.id}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => setCategoryIds(toggle(categoryIds, category.id))}
                                                className={cn(
                                                    "flex flex-col items-center gap-1.5 rounded-2xl border-2 p-2.5 transition-all",
                                                    active ? "border-primary bg-primary/5" : "border-transparent bg-muted/40 hover:bg-muted"
                                                )}
                                            >
                                                <CategoryBadge category={category} />
                                                <span className="line-clamp-2 text-center text-[11px] font-bold leading-tight text-foreground">
                                                    {category.name}
                                                </span>
                                            </button>
                                        )
                                    })}
                                </div>
                            )}

                            {target === "ACCOUNT" && (
                                <div className="space-y-2">
                                    {accounts.map((account: any) => {
                                        const active = accountIds.includes(account.id)
                                        return (
                                            <button
                                                key={account.id}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => setAccountIds(toggle(accountIds, account.id))}
                                                className={cn(
                                                    "flex w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left",
                                                    active ? "border-primary bg-primary/5" : "border-border"
                                                )}
                                            >
                                                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: account.color || "var(--primary)" }} />
                                                <span className="flex-1 truncate text-sm font-bold text-foreground">{account.name}</span>
                                                <span className="text-xs font-semibold text-muted-foreground">{account.currencyCode}</span>
                                                {active && <Check className="h-4 w-4 text-primary" />}
                                            </button>
                                        )
                                    })}
                                    {accounts.length === 0 && <p className="text-xs text-muted-foreground">Primero agrega una cuenta en Tarjetas.</p>}
                                </div>
                            )}
                        </>
                    )}

                    {step === 1 && (
                        <>
                            <div className="flex flex-wrap gap-2">
                                {Array.from(new Set([...enabled, currency])).map((code) => (
                                    <button
                                        key={code}
                                        type="button"
                                        onClick={() => setCurrency(code)}
                                        className={cn(
                                            "rounded-full px-4 py-1.5 text-xs font-extrabold",
                                            currency === code ? "bg-primary bg-brand-gradient text-white" : "bg-muted text-muted-foreground"
                                        )}
                                    >
                                        {code}
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    onClick={() => setCurrencyDialog(true)}
                                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-primary px-3 py-1.5 text-xs font-extrabold text-primary"
                                >
                                    <Plus className="h-3 w-3" /> Habilitar moneda
                                </button>
                            </div>

                            <div className="relative">
                                <span className="absolute left-5 top-1/2 -translate-y-1/2 text-2xl font-black text-muted-foreground">
                                    {getCurrencySymbol(currency)}
                                </span>
                                <Input
                                    aria-label="Límite del mes"
                                    type="number"
                                    inputMode="decimal"
                                    min="0"
                                    step="0.01"
                                    autoFocus
                                    value={amount}
                                    onChange={(event) => setAmount(event.target.value)}
                                    placeholder="0.00"
                                    className="h-20 rounded-3xl pl-16 text-4xl font-black tabular-nums md:text-4xl [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                                />
                            </div>

                            {history.isLoading && <p className="text-xs text-muted-foreground">Revisando lo que gastaste antes…</p>}

                            {ideas.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                    {ideas.map((idea) => (
                                        <button
                                            key={idea.label}
                                            type="button"
                                            onClick={() => setAmount(String(idea.amount))}
                                            className={cn(
                                                "rounded-2xl border px-3 py-2 text-left",
                                                value === idea.amount ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"
                                            )}
                                        >
                                            <span className="block text-[11px] font-semibold text-muted-foreground">{idea.label}</span>
                                            <span className="block text-sm font-black tabular-nums text-foreground">{formatMoney(idea.amount, currency)}</span>
                                        </button>
                                    ))}
                                </div>
                            )}

                            {history.data && (
                                <div className="rounded-3xl bg-muted/40 p-4">
                                    <p className="mb-3 text-xs font-extrabold text-foreground">Lo que has gastado aquí</p>
                                    <div className="flex h-32 items-end justify-between gap-3">
                                        {[...previous].reverse().concat(history.data.current).map((item) => (
                                            <div key={`${item.year}-${item.month}`} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                                                <span className="text-[10px] font-bold tabular-nums text-muted-foreground">
                                                    {Math.round(item.spent).toLocaleString("es-PE")}
                                                </span>
                                                <span
                                                    className={cn("w-full max-w-10 rounded-t-xl", value > 0 && item.spent > value ? "bg-brand-orange" : "bg-primary")}
                                                    style={{ height: `${Math.max(3, (item.spent / highest) * 70)}%` }}
                                                />
                                                <span className="text-[10px] font-semibold capitalize text-muted-foreground">{monthName(item)}</span>
                                            </div>
                                        ))}
                                    </div>
                                    {value > 0 && previous.some((item) => item.spent > value) && (
                                        <p className="mt-2 text-[11px] font-semibold text-muted-foreground">En naranja, los meses que habrían pasado este límite.</p>
                                    )}
                                </div>
                            )}
                        </>
                    )}

                    {step === 2 && (
                        <>
                            <div className="bg-primary bg-brand-gradient rounded-3xl p-5 text-white">
                                <p className="text-xs font-bold text-white/80">Límite del mes</p>
                                <p className="text-3xl font-black tabular-nums">{formatMoney(value, currency)}</p>
                                <p className="mt-2 text-xs font-semibold text-white/90">
                                    {spent > value
                                        ? `Ya llevas ${formatMoney(spent, currency)}: está ${formatMoney(spent - value, currency)} por encima.`
                                        : `Llevas ${formatMoney(spent, currency)}. Puedes gastar ${formatMoney(daily.perDay, currency)} al día durante ${daily.days} ${daily.days === 1 ? "día" : "días"}.`}
                                </p>
                            </div>

                            <label className="block space-y-1.5">
                                <span className="text-xs font-bold text-muted-foreground">Nombre</span>
                                <Input
                                    value={name}
                                    onChange={(event) => setName(event.target.value)}
                                    placeholder={finalName}
                                    className="h-11 rounded-2xl font-bold"
                                />
                            </label>

                            <div className="space-y-3">
                                <Option icon={Repeat} title="Renovar cada mes" detail="Se copia solo al mes siguiente." checked={autoRenew} onChange={setAutoRenew} />
                                {target === "ALL" && (
                                    <Option
                                        icon={Sigma}
                                        title="Presupuesto dinámico"
                                        detail="Si tienes topes por categoría o cuenta, el total pasa a ser su suma."
                                        checked={dynamic}
                                        onChange={setDynamic}
                                    />
                                )}
                            </div>
                        </>
                    )}
                </div>

                <div className="flex gap-2.5 border-t border-border/60 p-4">
                    <Button type="button" variant="outline" onClick={() => (step === 0 ? onClose() : setStep(step - 1))} className="h-11 rounded-full px-5 font-bold">
                        {step === 0 ? "Cancelar" : <><ArrowLeft className="mr-1 h-4 w-4" /> Atrás</>}
                    </Button>
                    <Button
                        type="button"
                        disabled={!canContinue || saving}
                        onClick={() => (step < 2 ? setStep(step + 1) : save())}
                        className="h-11 flex-1 rounded-full font-extrabold"
                    >
                        {saving ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : step < 2 ? (
                            <>Continuar <ChevronRight className="ml-1 h-4 w-4" /></>
                        ) : budget ? (
                            "Guardar cambios"
                        ) : (
                            "Crear presupuesto"
                        )}
                    </Button>
                </div>
                <EnableCurrencyDialog open={currencyDialog} onOpenChange={setCurrencyDialog} />
            </DialogContent>
        </Dialog>
    )
}

function Option({
    icon: Icon,
    title,
    detail,
    checked,
    onChange,
}: {
    icon: typeof Repeat
    title: string
    detail: string
    checked: boolean
    onChange: (value: boolean) => void
}) {
    return (
        <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Icon className="h-4 w-4" />
            </span>
            <span className="flex-1">
                <span className="block text-xs font-extrabold text-foreground">{title}</span>
                <span className="block text-[11px] text-muted-foreground">{detail}</span>
            </span>
            <Switch aria-label={title} checked={checked} onCheckedChange={onChange} />
        </div>
    )
}
