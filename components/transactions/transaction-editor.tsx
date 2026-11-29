"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
    AlertTriangle,
    ArrowDownUp,
    ArrowLeft,
    Calculator,
    CalendarClock,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Loader2,
    Paperclip,
    Plus,
    Sparkles,
    Tag,
    Trash2,
} from "lucide-react"
import { cn, formatAccountPillName } from "@/lib/utils"
import { getCurrencySymbol } from "@/lib/currencies"
import { Button } from "@/components/ui/button"
import { Form, FormField } from "@/components/ui/form"
import { ConfirmAlertModal } from "@/components/ui/confirm-alert-modal"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"
import { CategoryIcon } from "@/components/icons/category-icon"
import { PremiumDatePicker } from "@/components/ui/premium-date-picker"
import { PremiumTimePicker } from "@/components/ui/premium-time-picker"
import { PremiumCategoryPicker } from "@/components/ui/premium-category-picker"
import { PremiumCalculator } from "@/components/ui/premium-calculator"
import { useTransactionForm } from "./form/use-transaction-form"
import { SmartCapture, type CaptureDraft } from "@/components/capture/smart-capture"
import { useTransactionSuggestions, SuggestedTransaction } from "@/hooks/useTransactionSuggestions"
import { useSmartCategories } from "@/hooks/useSmartCategories"
import { useTags } from "@/hooks/useTags"
import { useBudget } from "@/hooks/useBudget"
import { useSettingsStore } from "@/hooks/useSettingsStore"
import { useFormat } from "@/hooks/useFormat"
import { toast } from "sonner"
import { showAppToast } from "@/components/ui/app-alert-toast"

export interface TransactionEditorProps {
    initialData?: any
    initialType?: "EXPENSE" | "INCOME" | "TRANSFER"
    initialAccountId?: string
    initialToAccountId?: string
    onSuccess?: () => void
    /** Empieza a grabar al abrir */
    autoStartVoice?: boolean
    /** Abre ya como programado, suscripción o repetitivo */
    initialMode?: string
}

const TRANSACTION_MODES = [
    { id: "DEFAULT", label: "Por defecto" },
    { id: "UPCOMING", label: "Próximamente" },
    { id: "SUBSCRIPTION", label: "Suscripción" },
    { id: "RECURRING", label: "Repetitivo" },
] as const

export function TransactionEditor({
    initialData,
    initialType,
    initialAccountId,
    initialToAccountId,
    onSuccess,
    autoStartVoice,
    initialMode,
}: TransactionEditorProps) {
    const router = useRouter()
    const { showAttachmentsButton, autoSuggestTitles } = useSettingsStore()
    const { tags: userTags, createTag } = useTags()
    const { formatMoney } = useFormat()

    const {
        form,
        activeTab,
        setActiveTab,
        onSubmit,
        accounts,
        categories,
        deleteTransaction,
    } = useTransactionForm(initialData, onSuccess, initialType, initialAccountId, initialToAccountId)

    const [isCalculatorOpen, setIsCalculatorOpen] = React.useState(false)
    const [isCategoryPickerOpen, setIsCategoryPickerOpen] = React.useState(false)
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false)
    const [isUploading, setIsUploading] = React.useState(false)
    const [showAutocomplete, setShowAutocomplete] = React.useState(false)
    const [newTagInput, setNewTagInput] = React.useState("")
    const [captureSource, setCaptureSource] = React.useState("")
    const formRef = React.useRef<HTMLDivElement>(null)

    const fileInputRef = React.useRef<HTMLInputElement>(null)
    const descContainerRef = React.useRef<HTMLDivElement>(null)

    const currentAmount = form.watch("amount")
    const currentDescription = form.watch("description") || ""
    const currentAccountId = form.watch("accountId")
    const transferToAccountId = form.watch("transferToAccountId")
    const currentCategoryId = form.watch("categoryId")
    const currentSubcategoryId = form.watch("subcategoryId")
    const currentMode = form.watch("mode") || "DEFAULT"
    const currentRecurrence = form.watch("recurrence") || "NONE"
    const recurrenceInterval = form.watch("recurrenceInterval") || 1
    const initialPaymentState = form.watch("initialPaymentState") || "PENDING"
    const recurrenceLimitMode = form.watch("recurrenceLimitMode") || "FOREVER"
    const recurrenceEndDate = form.watch("recurrenceEndDate") || ""
    const recurrenceCount = form.watch("recurrenceCount") || 12
    const reminderDays = form.watch("reminderDays") ?? 3
    const isAutoExecute = form.watch("isAutoExecute")
    const attachmentUrl = form.watch("attachmentUrl")
    const currentTags = form.watch("tags") || []
    const transactionDate = form.watch("transactionDate") || new Date()
    const isSubmitting = form.formState.isSubmitting

    // Smart suggestions (history + scheduled + live autocomplete)
    const { frequent, scheduled, recentCategoryIds, getAutocompleteMatches } =
        useTransactionSuggestions(activeTab)

    const autocompleteMatches = React.useMemo(
        () => (autoSuggestTitles ? getAutocompleteMatches(currentDescription, activeTab) : []),
        [autoSuggestTitles, getAutocompleteMatches, currentDescription, activeTab]
    )

    const [hasManualCategory, setHasManualCategory] = React.useState(Boolean(initialData))

    // Smart category prediction while typing
    const { data: smartCatData } = useSmartCategories(
        autoSuggestTitles && activeTab !== "TRANSFER" ? currentDescription : "",
        activeTab === "INCOME" ? "INCOME" : "EXPENSE",
        autoSuggestTitles && activeTab !== "TRANSFER"
    )
    const topSmartCategory = smartCatData?.suggestions?.[0]

    const isSmartCategoryAlreadySelected = Boolean(
        topSmartCategory &&
            currentCategoryId === topSmartCategory.categoryId &&
            (topSmartCategory.subcategoryId || "") === (currentSubcategoryId || "")
    )

    // Auto-select smart category while typing if user hasn't manually chosen one
    React.useEffect(() => {
        if (
            autoSuggestTitles &&
            activeTab !== "TRANSFER" &&
            !hasManualCategory &&
            topSmartCategory &&
            currentDescription.trim().length >= 3
        ) {
            form.setValue("categoryId", topSmartCategory.categoryId)
            form.setValue("subcategoryId", topSmartCategory.subcategoryId || "")
        }
    }, [autoSuggestTitles, topSmartCategory, hasManualCategory, currentDescription, activeTab, form])

    // Dictado o foto: rellena el formulario; el usuario revisa y guarda
    React.useEffect(() => {
        if (!initialMode) return
        form.setValue("mode", initialMode)
        if (initialMode !== "UPCOMING") form.setValue("recurrence", "MONTHLY")
        form.setValue("initialPaymentState", "PENDING")
    }, [initialMode, form])

    const applyCapture = (draft: CaptureDraft, source: string) => {
        handleTabChange(draft.type)
        form.setValue("amount", String(draft.amount))
        form.setValue("description", draft.description)
        if (draft.notes) form.setValue("notes", draft.notes)
        if (draft.date) {
            const date = new Date(`${draft.date}T12:00:00`)
            if (date.toDateString() !== new Date().toDateString()) form.setValue("transactionDate", date)
        }
        const account = accounts.find((a) => a.id === form.getValues("accountId"))
        if (account && account.currencyCode !== draft.currency) {
            const match = accounts.find((a) => a.currencyCode === draft.currency)
            if (match) form.setValue("accountId", match.id)
            else toast.warning(`No tienes una cuenta en ${draft.currency}. Revisa el monto.`)
        }
        const wanted = draft.categoryName?.toLowerCase()
        const category = categories.find(
            (c: any) => c.name?.toLowerCase() === wanted && (!c.type || c.type === draft.type)
        )
        if (category) {
            setHasManualCategory(true)
            form.setValue("categoryId", category.id)
            form.setValue("subcategoryId", "")
        }
        setCaptureSource(source)
        // El borrador queda a la vista para revisarlo
        requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
    }

    const toggleTag = (tagName: string) => {
        const exists = currentTags.includes(tagName)
        form.setValue(
            "tags",
            exists ? currentTags.filter((t) => t !== tagName) : [...currentTags, tagName]
        )
    }

    const handleInlineCreateTag = async () => {
        const name = newTagInput.trim()
        if (!name) return
        try {
            await createTag.mutateAsync({ name })
            if (!currentTags.includes(name)) {
                form.setValue("tags", [...currentTags, name])
            }
            setNewTagInput("")
        } catch {
            // error handled in hook
        }
    }

    // Close autocomplete when clicking outside
    React.useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (descContainerRef.current && !descContainerRef.current.contains(e.target as Node)) {
                setShowAutocomplete(false)
            }
        }
        document.addEventListener("mousedown", handleClickOutside)
        return () => document.removeEventListener("mousedown", handleClickOutside)
    }, [])

    const currentAccount = accounts.find((a) => a.id === currentAccountId)
    const transferToAccount = accounts.find((a) => a.id === transferToAccountId)
    const currencySymbol = getCurrencySymbol(currentAccount?.currencyCode)

    const currentCategory = categories.find((c: any) => c.id === currentCategoryId)
    const currentSubcategory = currentCategory?.subcategories?.find(
        (s: any) => s.id === currentSubcategoryId
    )

    // Real-time budget check for expenses
    const safeTxDate = transactionDate instanceof Date ? transactionDate : new Date(transactionDate)
    const { budgets } = useBudget(safeTxDate.getFullYear(), safeTxDate.getMonth() + 1)

    const budgetAlert = React.useMemo(() => {
        if (activeTab !== "EXPENSE" || !currentCategoryId || !budgets?.length) return null
        const budget = budgets.find(
            (b: any) =>
                b.include_categories?.includes(currentCategoryId) ||
                (currentSubcategoryId && b.include_categories?.includes(currentSubcategoryId))
        )
        if (!budget) return null
        const limit = Number(budget.amount)
        const spentSoFar = Number(budget.stats?.spent || 0)
        const newTotal = spentSoFar + Number(currentAmount || 0)
        const pct = limit > 0 ? (newTotal / limit) * 100 : 0
        const remaining = limit - newTotal
        if (pct > 100) {
            return {
                type: "exceeded" as const,
                message: `Excederás el presupuesto "${budget.name}"`,
                details: `Proyectado: ${currencySymbol}${newTotal.toFixed(2)} / ${currencySymbol}${limit.toFixed(2)}`,
            }
        }
        if (pct >= 85) {
            return {
                type: "critical" as const,
                message: `Presupuesto "${budget.name}" casi al límite`,
                details: `Restante estimado: ${currencySymbol}${remaining.toFixed(2)}`,
            }
        }
        return null
    }, [activeTab, currentCategoryId, currentSubcategoryId, budgets, currentAmount, currencySymbol])

    // Apply a smart suggestion chip or autocomplete item
    const applySuggestion = (item: SuggestedTransaction) => {
        form.setValue("description", item.description)
        if (item.categoryId && activeTab !== "TRANSFER") {
            form.setValue("categoryId", item.categoryId)
            form.setValue("subcategoryId", item.subcategoryId || "")
        }
        // Preserve current user's selected account (best practice: don't surprise user by changing payment account)
        // Only set account if none was selected yet
        if (!currentAccountId && item.accountId && accounts.some((a) => a.id === item.accountId)) {
            form.setValue("accountId", item.accountId)
        }
        if (item.transferToAccountId && activeTab === "TRANSFER" && !transferToAccountId) {
            form.setValue("transferToAccountId", item.transferToAccountId)
        }
        if (item.lastAmount > 0 && (!currentAmount || currentAmount === "0")) {
            form.setValue("amount", String(item.lastAmount))
        }
        if (item.isScheduled && item.mode && item.mode !== "DEFAULT") {
            form.setValue("mode", item.mode)
            if (item.recurrence && item.recurrence !== "NONE") {
                form.setValue("recurrence", item.recurrence as any)
            }
        }
        setShowAutocomplete(false)
    }

    const handleTabChange = (nextTab: "EXPENSE" | "INCOME" | "TRANSFER") => {
        setActiveTab(nextTab)
        form.setValue("type", nextTab)
        if (nextTab === "TRANSFER") {
            if (!transferToAccountId || transferToAccountId === currentAccountId) {
                const other = accounts.find((a) => a.id !== currentAccountId)
                if (other) form.setValue("transferToAccountId", other.id)
            }
        } else {
            // Clear category if it doesn't belong to new tab type
            if (currentCategory && currentCategory.type && currentCategory.type !== nextTab) {
                form.setValue("categoryId", "")
                form.setValue("subcategoryId", "")
            }
        }
    }

    const handleSwapTransferAccounts = () => {
        if (!currentAccountId || !transferToAccountId) return
        form.setValue("accountId", transferToAccountId)
        form.setValue("transferToAccountId", currentAccountId)
    }

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        setIsUploading(true)
        try {
            const fd = new FormData()
            fd.append("file", file)
            const res = await fetch("/api/google-drive/upload", { method: "POST", body: fd })
            if (!res.ok) throw new Error("No se pudo subir el comprobante")
            const data = await res.json()
            form.setValue("attachmentUrl", data.webViewLink || data.url || "")
            toast.success("Comprobante adjuntado")
        } catch (err: any) {
            toast.error(err?.message || "Error al subir comprobante")
        } finally {
            setIsUploading(false)
        }
    }

    const handleFormInvalid = (errors: Record<string, any>) => {
        if (accounts.length === 0) {
            showAppToast.warning({
                title: "Primero crea una cuenta",
                description: "Necesitas al menos una cuenta (Efectivo o Banco) para registrar movimientos.",
                actionLabel: "Crear cuenta",
                onAction: () => router.push("/dashboard/accounts"),
            })
            return
        }
        if (activeTab === "TRANSFER" && accounts.length < 2) {
            showAppToast.warning({
                title: "Necesitas al menos 2 cuentas",
                description: "Para transferir dinero debes tener una cuenta de origen y otra de destino.",
                actionLabel: "Crear cuenta",
                onAction: () => router.push("/dashboard/accounts"),
            })
            return
        }
        if (errors?.accountId) {
            showAppToast.warning({
                title: activeTab === "INCOME" ? "Selecciona una cuenta destino" : "Selecciona una cuenta de origen",
                description: "Elige una cuenta antes de guardar el movimiento.",
            })
            return
        }
        if (errors?.transferToAccountId) {
            showAppToast.warning({
                title: "Selecciona la cuenta de destino",
                description: String(errors.transferToAccountId?.message || "Debe ser diferente a la cuenta de origen."),
            })
            return
        }
        if (errors?.amount) {
            showAppToast.warning({
                title: "Ingresa un monto válido",
                description: String(errors.amount?.message || "El monto debe ser mayor a 0."),
            })
            return
        }
        if (errors?.expenseCategoryId || errors?.incomeCategoryId) {
            showAppToast.warning({
                title: "Selecciona una categoría",
                description: "Elige una categoría para clasificar este movimiento.",
            })
            return
        }
        if (errors?.description) {
            showAppToast.warning({
                title: "Falta la descripción",
                description: String(errors.description?.message || "Escribe una descripción breve."),
            })
            return
        }
        const firstMsg = Object.values(errors || {})
            .map((e: any) => e?.message)
            .find(Boolean)
        showAppToast.warning({
            title: "Revisa los campos requeridos",
            description: String(firstMsg || "Completa los datos obligatorios antes de continuar."),
        })
    }

    const activeSuggestions = scheduled.length && !frequent.length ? scheduled : frequent
    const isScheduledMode = currentMode !== "DEFAULT"
    const [showMore, setShowMore] = React.useState(
        Boolean(
            initialData &&
                (isScheduledMode || form.getValues("notes") || attachmentUrl || currentTags.length)
        )
    )
    // Un movimiento programado nunca queda oculto tras "Más opciones"
    const moreOpen = showMore || isScheduledMode
    const typeLabel = activeTab === "INCOME" ? "ingreso" : activeTab === "TRANSFER" ? "transferencia" : "gasto"
    const amountTone =
        activeTab === "INCOME"
            ? "text-emerald-600 dark:text-emerald-400"
            : activeTab === "TRANSFER"
              ? "text-primary"
              : "text-foreground"

    const projected = (() => {
        if (!currentAccount) return null
        const isCard = currentAccount.accountType === "CREDIT_CARD"
        const limit = Math.max(0, Number(currentAccount.creditLimit ?? 0))
        const used = Math.abs(Number(currentAccount.usedBalance ?? 0))
        const now = isCard
            ? Math.max(0, limit - used)
            : Number(currentAccount.currentBalance ?? currentAccount.balance ?? 0)
        const delta = Number(currentAmount || 0)
        const next = activeTab === "INCOME" ? (isCard ? Math.min(limit, now + delta) : now + delta) : now - delta
        return { isCard, now, next }
    })()

    const card = "rounded-[2rem] bg-card border border-border/70 shadow-sm p-5"
    const label = "text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground"
    const field =
        "w-full h-12 rounded-full bg-muted/35 border border-border/70 px-5 text-sm font-bold text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50"
    const chip = (selected: boolean) =>
        cn(
            "px-4 py-2 rounded-full text-xs font-extrabold border transition-colors active:scale-95 cursor-pointer",
            selected
                ? "bg-primary text-primary-foreground border-primary shadow-md shadow-primary/20"
                : "bg-card text-foreground/80 border-border/70 hover:border-primary/40"
        )

    return (
        <div className="max-w-[640px] mx-auto w-full space-y-3 animate-in fade-in duration-200">
            <header className="flex items-center gap-3 px-1">
                <button
                    type="button"
                    onClick={() => router.back()}
                    aria-label="Volver"
                    className="h-10 w-10 rounded-full bg-card border border-border/70 hover:bg-muted flex items-center justify-center cursor-pointer"
                >
                    <ArrowLeft className="h-4.5 w-4.5" />
                </button>
                <h1 className="flex-1 text-xl sm:text-2xl font-black text-foreground leading-tight">
                    {initialData ? "Editar movimiento" : "Nuevo movimiento"}
                </h1>
                {initialData && (
                    <button
                        type="button"
                        onClick={() => setIsDeleteDialogOpen(true)}
                        aria-label="Eliminar movimiento"
                        className="h-10 w-10 rounded-full border border-border/70 bg-card text-muted-foreground hover:text-destructive flex items-center justify-center cursor-pointer"
                    >
                        <Trash2 className="h-4.5 w-4.5" />
                    </button>
                )}
            </header>

            {!initialData && (
                <>
                    <SmartCapture onDraft={applyCapture} autoStartVoice={autoStartVoice} />
                    <div className="flex items-center gap-3 px-2" aria-hidden>
                        <span className="h-px flex-1 bg-border" />
                        <span className={label}>o escríbelo</span>
                        <span className="h-px flex-1 bg-border" />
                    </div>
                </>
            )}

            <Form {...form}>
                <form
                    onSubmit={form.handleSubmit((values) => onSubmit(values, false), handleFormInvalid)}
                    className="space-y-3"
                >
                    <div ref={formRef} className={cn(card, "space-y-4 scroll-mt-4", captureSource && currentAmount && "ring-2 ring-primary/40")}>
                        {captureSource && currentAmount && (
                            <div className="flex items-start gap-2 rounded-2xl bg-primary/10 text-primary px-4 py-3" role="status">
                                <Sparkles className="h-4 w-4 shrink-0 mt-0.5" />
                                <p className="text-xs font-bold">
                                    {captureSource}. Revisa los datos y guarda.
                                </p>
                            </div>
                        )}

                        <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-muted/60 border border-border/50">
                            {(
                                [
                                    { id: "EXPENSE", label: "Gasto" },
                                    { id: "INCOME", label: "Ingreso" },
                                    { id: "TRANSFER", label: "Transferir" },
                                ] as const
                            ).map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    aria-pressed={activeTab === tab.id}
                                    onClick={() => handleTabChange(tab.id)}
                                    className={cn(
                                        "py-2 rounded-full text-xs sm:text-sm font-extrabold transition-colors cursor-pointer",
                                        activeTab === tab.id
                                            ? "bg-primary text-primary-foreground shadow-sm"
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center justify-center gap-2">
                            <span className="text-2xl font-black text-muted-foreground">{currencySymbol}</span>
                            <input
                                inputMode="decimal"
                                aria-label="Monto"
                                placeholder="0.00"
                                value={currentAmount || ""}
                                onChange={(e) =>
                                    form.setValue(
                                        "amount",
                                        e.target.value.replace(",", ".").replace(/[^0-9.]/g, "")
                                    )
                                }
                                size={Math.max(4, (currentAmount || "").length)}
                                className={cn(
                                    "bg-transparent text-5xl font-black tabular-nums text-center focus:outline-none max-w-[70%] placeholder:text-muted-foreground/40",
                                    amountTone
                                )}
                            />
                            <button
                                type="button"
                                onClick={() => setIsCalculatorOpen(true)}
                                aria-label="Abrir calculadora"
                                className="h-10 w-10 rounded-full border border-border/70 hover:bg-muted flex items-center justify-center text-muted-foreground cursor-pointer"
                            >
                                <Calculator className="h-4.5 w-4.5" />
                            </button>
                        </div>

                        <div ref={descContainerRef} className="relative">
                            <FormField
                                control={form.control}
                                name="description"
                                render={({ field: input }) => (
                                    <input
                                        {...input}
                                        type="text"
                                        autoComplete="off"
                                        aria-label="Descripción"
                                        placeholder="¿En qué fue? (almuerzo, Uber, sueldo...)"
                                        onFocus={() => setShowAutocomplete(true)}
                                        onChange={(e) => {
                                            input.onChange(e)
                                            setShowAutocomplete(true)
                                            if (!e.target.value.trim()) setHasManualCategory(false)
                                        }}
                                        className={field}
                                    />
                                )}
                            />
                            {showAutocomplete && currentDescription.trim() && autocompleteMatches.length > 0 && (
                                <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-3xl border border-border/70 bg-popover p-1.5 shadow-2xl">
                                    {autocompleteMatches.map((match) => (
                                        <button
                                            key={match.id}
                                            type="button"
                                            onClick={() => applySuggestion(match)}
                                            className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-2xl hover:bg-muted text-left cursor-pointer"
                                        >
                                            <span className="min-w-0">
                                                <span className="block text-sm font-bold truncate">{match.description}</span>
                                                <span className="block text-[11px] text-muted-foreground truncate">
                                                    {match.categoryName || "Sin categoría"}
                                                </span>
                                            </span>
                                            {match.lastAmount > 0 && (
                                                <span className="text-xs font-extrabold tabular-nums text-primary">
                                                    {getCurrencySymbol(match.currencyCode)}
                                                    {match.lastAmount.toFixed(2)}
                                                </span>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {!initialData && !currentDescription.trim() && activeSuggestions.length > 0 && (
                            <div className="flex gap-2 overflow-x-auto no-scrollbar" aria-label="Movimientos frecuentes">
                                {activeSuggestions.slice(0, 6).map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => applySuggestion(item)}
                                        className="shrink-0 px-3.5 py-1.5 rounded-full bg-primary/10 hover:bg-primary/18 text-primary text-xs font-extrabold cursor-pointer"
                                    >
                                        {item.description}
                                        {item.lastAmount > 0 &&
                                            ` · ${getCurrencySymbol(item.currencyCode)}${item.lastAmount.toFixed(0)}`}
                                    </button>
                                ))}
                            </div>
                        )}

                        {activeTab !== "TRANSFER" && (
                            <button
                                type="button"
                                onClick={() => setIsCategoryPickerOpen(true)}
                                className="w-full flex items-center gap-3 rounded-full border border-border/70 hover:border-primary/40 pl-2 pr-4 h-14 text-left cursor-pointer"
                            >
                                <span
                                    className="h-10 w-10 rounded-full flex items-center justify-center text-white shrink-0"
                                    style={{ backgroundColor: currentCategory?.color || "var(--primary)" }}
                                >
                                    <CategoryIcon
                                        name={currentSubcategory?.icon || currentCategory?.icon || "circle-help"}
                                        className="h-5 w-5"
                                    />
                                </span>
                                <span className="flex-1 min-w-0 text-sm font-extrabold truncate">
                                    {currentCategory
                                        ? [currentCategory.name, currentSubcategory?.name].filter(Boolean).join(" · ")
                                        : "Elegir categoría"}
                                </span>
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                            </button>
                        )}

                        {topSmartCategory &&
                            activeTab !== "TRANSFER" &&
                            currentDescription.trim().length >= 3 &&
                            !isSmartCategoryAlreadySelected && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        form.setValue("categoryId", topSmartCategory.categoryId)
                                        form.setValue("subcategoryId", topSmartCategory.subcategoryId || "")
                                        setHasManualCategory(true)
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 hover:bg-primary/18 text-primary px-3.5 py-1.5 text-xs font-extrabold cursor-pointer"
                                >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    Sugerida:{" "}
                                    {[topSmartCategory.categoryName, topSmartCategory.subcategoryName]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </button>
                            )}

                        {budgetAlert && (
                            <div className="flex items-start gap-2 rounded-2xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs">
                                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                                <p className="font-bold text-foreground">
                                    {budgetAlert.message}
                                    <span className="block font-semibold text-muted-foreground">{budgetAlert.details}</span>
                                </p>
                            </div>
                        )}

                        {accounts.length === 0 ? (
                            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex items-center justify-between gap-3">
                                <p className="text-xs font-bold">Primero crea una cuenta para registrar movimientos.</p>
                                <Button type="button" size="sm" className="rounded-full" onClick={() => router.push("/dashboard/accounts")}>
                                    Crear cuenta
                                </Button>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <p className={label}>{activeTab === "INCOME" ? "Entra a" : "Sale de"}</p>
                                <div className="flex flex-wrap gap-2">
                                    {accounts.map((acc) => (
                                        <button
                                            key={acc.id}
                                            type="button"
                                            aria-pressed={currentAccountId === acc.id}
                                            onClick={() => form.setValue("accountId", acc.id)}
                                            className={chip(currentAccountId === acc.id)}
                                        >
                                            {formatAccountPillName(acc.name, acc.currencyCode)}
                                        </button>
                                    ))}
                                </div>
                                {projected && (
                                    <p className="text-xs text-muted-foreground font-semibold">
                                        {projected.isCard ? "Crédito disponible" : "Saldo"}{" "}
                                        {formatMoney(projected.now, currentAccount!.currencyCode)}
                                        {Number(currentAmount) > 0 && (
                                            <>
                                                {" → "}
                                                <span className={cn("font-black", projected.next < 0 ? "text-rose-500" : "text-primary")}>
                                                    {formatMoney(projected.next, currentAccount!.currencyCode)}
                                                </span>
                                            </>
                                        )}
                                    </p>
                                )}
                            </div>
                        )}

                        {activeTab === "TRANSFER" && accounts.length > 0 && (
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <p className={label}>Entra a</p>
                                    <button
                                        type="button"
                                        onClick={handleSwapTransferAccounts}
                                        className="inline-flex items-center gap-1 text-xs font-extrabold text-primary cursor-pointer"
                                    >
                                        <ArrowDownUp className="h-3.5 w-3.5" />
                                        Invertir
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {accounts
                                        .filter((acc) => acc.id !== currentAccountId)
                                        .map((acc) => (
                                            <button
                                                key={acc.id}
                                                type="button"
                                                aria-pressed={transferToAccountId === acc.id}
                                                onClick={() => form.setValue("transferToAccountId", acc.id)}
                                                className={chip(transferToAccountId === acc.id)}
                                            >
                                                {formatAccountPillName(acc.name, acc.currencyCode)}
                                            </button>
                                        ))}
                                </div>
                                {transferToAccount?.accountType === "CREDIT_CARD" && (
                                    <p className="text-xs font-semibold text-primary">
                                        Pago de tarjeta · deuda actual{" "}
                                        {formatMoney(
                                            Math.abs(Number(transferToAccount.usedBalance ?? 0)),
                                            transferToAccount.currencyCode
                                        )}
                                    </p>
                                )}
                                {currentAccount &&
                                    transferToAccount &&
                                    currentAccount.currencyCode !== transferToAccount.currencyCode && (
                                        <p className="text-xs font-semibold text-primary">
                                            {currentAccount.currencyCode} → {transferToAccount.currencyCode}: se aplicará la tasa vigente.
                                        </p>
                                    )}
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                            <PremiumDatePicker label="Fecha" value={safeTxDate} onChange={(d) => form.setValue("transactionDate", d)} />
                            <PremiumTimePicker label="Hora" value={safeTxDate} onChange={(d) => form.setValue("transactionDate", d)} />
                        </div>

                        <button
                            type="button"
                            aria-expanded={moreOpen}
                            onClick={() => setShowMore((v) => !v)}
                            className="w-full flex items-center justify-between text-xs font-extrabold text-primary pt-1 cursor-pointer"
                        >
                            <span>Más opciones: repetir, notas, etiquetas, adjunto</span>
                            <ChevronDown className={cn("h-4 w-4 transition-transform", moreOpen && "rotate-180")} />
                        </button>

                        {moreOpen && (
                            <div className="space-y-4 border-t border-border/50 pt-4">
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <p className={label}>Cuándo se cobra</p>
                                        <button
                                            type="button"
                                            onClick={() => router.push("/dashboard/subscriptions")}
                                            className="text-[11px] font-extrabold text-primary cursor-pointer"
                                        >
                                            Ver programados →
                                        </button>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {TRANSACTION_MODES.map((m) => {
                                            const active = currentMode === m.id
                                            return (
                                                <button
                                                    key={m.id}
                                                    type="button"
                                                    onClick={() => {
                                                        form.setValue("mode", m.id)
                                                        if (m.id === "SUBSCRIPTION" || m.id === "RECURRING") {
                                                            if (currentRecurrence === "NONE") {
                                                                form.setValue("recurrence", "MONTHLY")
                                                            }
                                                            form.setValue("initialPaymentState", "PENDING")
                                                        } else if (m.id === "UPCOMING") {
                                                            form.setValue("recurrence", "NONE")
                                                            form.setValue("initialPaymentState", "PENDING")
                                                        } else {
                                                            form.setValue("recurrence", "NONE")
                                                            form.setValue("initialPaymentState", "PAID_TODAY")
                                                        }
                                                    }}
                                                    className={cn(
                                                        "px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold border transition-all active:scale-95 cursor-pointer",
                                                        active
                                                            ? "bg-primary text-primary-foreground border-primary shadow-md shadow-primary/20"
                                                            : "bg-card text-foreground/80 border-border/70 hover:border-primary/40"
                                                    )}
                                                >
                                                    {m.label}
                                                </button>
                                            )
                                        })}
                                    </div>

                                    {/* Dynamic Scheduling, Due Date, Frequency & Reminder Panel (Cashew Style) */}
                                    {(currentMode === "UPCOMING" ||
                                        currentMode === "SUBSCRIPTION" ||
                                        currentMode === "RECURRING") && (
                                        <div className="rounded-3xl bg-muted/45 border border-border/70 p-4 sm:p-5 space-y-4 animate-in fade-in slide-in-from-top-1">
                                            {/* A. DUE DATE / NEXT BILLING DATE */}
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/50">
                                                <div className="space-y-0.5">
                                                    <span className="text-xs font-extrabold text-foreground flex items-center gap-1.5">
                                                        <CalendarClock className="h-4 w-4 text-primary" />
                                                        {currentMode === "UPCOMING"
                                                            ? "Fecha de vencimiento programada"
                                                            : initialPaymentState === "PAID_TODAY"
                                                              ? "Fecha de pago inicial"
                                                              : "Fecha de vencimiento / próximo cobro"}
                                                    </span>
                                                    <p className="text-[11px] text-muted-foreground">
                                                        {initialPaymentState === "PENDING"
                                                            ? "No afectará tu saldo hasta que toques '¿Pagar?' o se ejecute en su vencimiento."
                                                            : "Se descontará hoy de tu saldo y se programará el siguiente ciclo."}
                                                    </p>
                                                </div>
                                                <div className="shrink-0">
                                                    <PremiumDatePicker
                                                        value={safeTxDate}
                                                        onChange={(d) => form.setValue("transactionDate", d)}
                                                        label="Vencimiento"
                                                    />
                                                </div>
                                            </div>

                                            {/* B. INITIAL PAYMENT STATE (Cashew: Pendiente '¿Pagar?' vs Pagado Hoy) */}
                                            {(currentMode === "SUBSCRIPTION" || currentMode === "RECURRING") && (
                                                <div className="space-y-1.5">
                                                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                                        Estado de este cobro
                                                    </span>
                                                    <div className="grid grid-cols-2 gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                form.setValue("initialPaymentState", "PENDING")
                                                            }
                                                            className={cn(
                                                                "py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer",
                                                                initialPaymentState === "PENDING"
                                                                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                                                                    : "bg-card text-muted-foreground hover:text-foreground border-border/60"
                                                            )}
                                                        >
                                                            Pendiente ("¿Pagar?")
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                form.setValue("initialPaymentState", "PAID_TODAY")
                                                            }
                                                            className={cn(
                                                                "py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer",
                                                                initialPaymentState === "PAID_TODAY"
                                                                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                                                                    : "bg-card text-muted-foreground hover:text-foreground border-border/60"
                                                            )}
                                                        >
                                                            Ya pagado hoy
                                                        </button>
                                                    </div>
                                                </div>
                                            )}

                                            {/* C. CASHEW "REPETIR CADA [N] [UNIDAD]" + "PARA SIEMPRE / HASTA FECHA / N COBROS" */}
                                            {(currentMode === "SUBSCRIPTION" || currentMode === "RECURRING") && (
                                                <div className="rounded-2xl bg-card/80 border border-border/60 p-3.5 space-y-3">
                                                    <div className="flex flex-wrap items-center justify-center gap-2 text-sm font-black text-foreground">
                                                        <span>Repetir cada</span>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            max={99}
                                                            value={recurrenceInterval}
                                                            onChange={(e) =>
                                                                form.setValue(
                                                                    "recurrenceInterval",
                                                                    Math.max(1, Math.min(99, Number(e.target.value) || 1))
                                                                )
                                                            }
                                                            className="w-14 h-9 rounded-xl bg-muted border border-border/70 text-center text-sm font-black text-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                                                        />
                                                        <div className="inline-flex rounded-xl bg-muted p-0.5 border border-border/60">
                                                            {(
                                                                [
                                                                    { id: "DAILY", label: recurrenceInterval > 1 ? "días" : "día" },
                                                                    { id: "WEEKLY", label: recurrenceInterval > 1 ? "semanas" : "semana" },
                                                                    { id: "MONTHLY", label: recurrenceInterval > 1 ? "meses" : "mes" },
                                                                    { id: "YEARLY", label: recurrenceInterval > 1 ? "años" : "año" },
                                                                ] as const
                                                            ).map((u) => (
                                                                <button
                                                                    key={u.id}
                                                                    type="button"
                                                                    onClick={() => form.setValue("recurrence", u.id)}
                                                                    className={cn(
                                                                        "px-2.5 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer",
                                                                        currentRecurrence === u.id
                                                                            ? "bg-primary text-primary-foreground shadow-xs"
                                                                            : "text-muted-foreground hover:text-foreground"
                                                                    )}
                                                                >
                                                                    {u.label}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>

                                                    {/* Limit Mode: Para siempre / Hasta una fecha / Por N cobros */}
                                                    <div className="flex flex-col items-center gap-2 pt-1 border-t border-border/40">
                                                        <div className="inline-flex items-center gap-1.5">
                                                            {(
                                                                [
                                                                    { id: "FOREVER", label: "Para siempre" },
                                                                    { id: "UNTIL_DATE", label: "Hasta una fecha" },
                                                                    { id: "COUNT", label: "Por N cobros" },
                                                                ] as const
                                                            ).map((lim) => (
                                                                <button
                                                                    key={lim.id}
                                                                    type="button"
                                                                    onClick={() =>
                                                                        form.setValue("recurrenceLimitMode", lim.id)
                                                                    }
                                                                    className={cn(
                                                                        "px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer",
                                                                        recurrenceLimitMode === lim.id
                                                                            ? "bg-primary/15 text-primary ring-1 ring-primary/30"
                                                                            : "text-muted-foreground hover:text-foreground"
                                                                    )}
                                                                >
                                                                    {lim.label}
                                                                </button>
                                                            ))}
                                                        </div>

                                                        {recurrenceLimitMode === "UNTIL_DATE" && (
                                                            <div className="flex items-center gap-2 pt-1">
                                                                <span className="text-xs font-semibold text-muted-foreground">
                                                                    Finaliza el:
                                                                </span>
                                                                <input
                                                                    type="date"
                                                                    value={recurrenceEndDate || ""}
                                                                    onChange={(e) =>
                                                                        form.setValue("recurrenceEndDate", e.target.value)
                                                                    }
                                                                    className="h-8 rounded-xl bg-muted border border-border/70 px-2.5 text-xs font-bold text-foreground"
                                                                />
                                                            </div>
                                                        )}

                                                        {recurrenceLimitMode === "COUNT" && (
                                                            <div className="flex items-center gap-2 pt-1">
                                                                <span className="text-xs font-semibold text-muted-foreground">
                                                                    Total de cobros:
                                                                </span>
                                                                <input
                                                                    type="number"
                                                                    min={2}
                                                                    max={240}
                                                                    value={recurrenceCount}
                                                                    onChange={(e) =>
                                                                        form.setValue(
                                                                            "recurrenceCount",
                                                                            Math.max(2, Number(e.target.value) || 2)
                                                                        )
                                                                    }
                                                                    className="w-16 h-8 rounded-xl bg-muted border border-border/70 text-center text-xs font-black text-primary"
                                                                />
                                                                <span className="text-xs text-muted-foreground">
                                                                    ciclos
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}

                                            {/* D. REMINDER / NOTIFICATION DAYS & AUTO-PAY SWITCH */}
                                            <div className="space-y-2.5 pt-1">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <span className="text-xs font-bold text-foreground">
                                                        Notificación de vencimiento
                                                    </span>
                                                    <div className="flex items-center gap-1">
                                                        {[
                                                            { days: 0, label: "Mismo día" },
                                                            { days: 1, label: "1d antes" },
                                                            { days: 3, label: "3d antes" },
                                                            { days: 7, label: "7d antes" },
                                                        ].map((rem) => (
                                                            <button
                                                                key={rem.days}
                                                                type="button"
                                                                onClick={() =>
                                                                    form.setValue("reminderDays", rem.days)
                                                                }
                                                                className={cn(
                                                                    "px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer",
                                                                    reminderDays === rem.days
                                                                        ? "bg-primary text-primary-foreground border-primary"
                                                                        : "bg-card text-muted-foreground border-border/60 hover:text-foreground"
                                                                )}
                                                            >
                                                                {rem.label}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>

                                                <div className="flex items-center justify-between pt-2 border-t border-border/40">
                                                    <div>
                                                        <p className="text-xs font-bold text-foreground">
                                                            Auto-pagar al llegar la fecha de vencimiento
                                                        </p>
                                                        <p className="text-[11px] text-muted-foreground">
                                                            {isAutoExecute
                                                                ? "Se cobrará automáticamente en la fecha de vencimiento."
                                                                : "Quedará con el botón '¿Pagar?' para que confirmes manualmente."}
                                                        </p>
                                                    </div>
                                                    <Switch
                                                        checked={isAutoExecute}
                                                        onCheckedChange={(v) => {
                                                            form.setValue("isAutoExecute", v)
                                                            form.setValue("scheduledType", v ? "AUTO" : "MANUAL")
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <FormField
                                    control={form.control}
                                    name="notes"
                                    render={({ field: input }) => (
                                        <input {...input} type="text" aria-label="Notas" placeholder="Notas opcionales" className={field} />
                                    )}
                                />

                                    {/* Etiquetas creables */}
                                    <div className="bg-muted/40 rounded-2xl p-3.5 space-y-2.5 border border-border/40">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                                <Tag className="w-3.5 h-3.5 text-primary" />
                                                Etiquetas
                                            </span>
                                            {currentTags.length > 0 && (
                                                <span className="text-[10px] font-bold text-primary">
                                                    {currentTags.length} seleccionada(s)
                                                </span>
                                            )}
                                        </div>

                                        {userTags.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {userTags.map((tag) => {
                                                    const selected = currentTags.includes(tag.name)
                                                    return (
                                                        <button
                                                            key={tag.id}
                                                            type="button"
                                                            onClick={() => toggleTag(tag.name)}
                                                            className={cn(
                                                                "px-2.5 py-1 rounded-full text-xs font-semibold transition-all border flex items-center gap-1.5",
                                                                selected
                                                                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                                                                    : "bg-card text-foreground/80 border-border/70 hover:bg-muted"
                                                            )}
                                                        >
                                                            <span
                                                                className="h-2 w-2 rounded-full"
                                                                style={{
                                                                    backgroundColor: selected ? "#fff" : tag.color,
                                                                }}
                                                            />
                                                            {tag.name}
                                                        </button>
                                                    )
                                                })}
                                            </div>
                                        )}

                                        <div className="flex items-center gap-2">
                                            <input
                                                type="text"
                                                value={newTagInput}
                                                onChange={(e) => setNewTagInput(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") {
                                                        e.preventDefault()
                                                        handleInlineCreateTag()
                                                    }
                                                }}
                                                placeholder="Crear etiqueta rápida..."
                                                className="flex-1 h-8 rounded-xl bg-card border border-border/60 px-3 text-xs font-medium text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50"
                                            />
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="secondary"
                                                disabled={!newTagInput.trim() || createTag.isPending}
                                                onClick={handleInlineCreateTag}
                                                className="h-8 px-3 rounded-xl text-xs font-bold shrink-0"
                                            >
                                                <Plus className="h-3.5 w-3.5 mr-1" />
                                                Agregar
                                            </Button>
                                        </div>
                                    </div>

                                    {/* Attach Receipt */}
                                    {showAttachmentsButton && (
                                    <div
                                        onClick={() => !isUploading && fileInputRef.current?.click()}
                                        className={cn(
                                            "bg-muted/60 dark:bg-muted/40 hover:bg-muted/80 rounded-2xl flex items-center gap-3.5 px-4 sm:px-5 h-13 transition-all cursor-pointer",
                                            isUploading && "opacity-60 pointer-events-none"
                                        )}
                                    >
                                        <input
                                            type="file"
                                            ref={fileInputRef}
                                            onChange={handleFileUpload}
                                            className="hidden"
                                            accept="image/*,application/pdf"
                                        />
                                        {isUploading ? (
                                            <Loader2 className="w-5 h-5 text-primary animate-spin shrink-0" />
                                        ) : attachmentUrl ? (
                                            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                                        ) : (
                                            <Paperclip className="w-5 h-5 text-muted-foreground shrink-0" />
                                        )}
                                        <span
                                            className={cn(
                                                "flex-1 text-sm font-semibold",
                                                attachmentUrl ? "text-emerald-600" : "text-muted-foreground"
                                            )}
                                        >
                                            {isUploading
                                                ? "Subiendo comprobante..."
                                                : attachmentUrl
                                                  ? "Comprobante adjunto"
                                                  : "Adjuntar comprobante"}
                                        </span>
                                        {attachmentUrl ? (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation()
                                                    form.setValue("attachmentUrl", "")
                                                }}
                                                className="text-xs font-bold text-destructive hover:underline"
                                            >
                                                Quitar
                                            </button>
                                        ) : (
                                            <Plus className="h-4 w-4 text-muted-foreground" />
                                        )}
                                    </div>
                                    )}
                            </div>
                        )}
                    </div>

                    <div className="sticky bottom-3 z-20 flex gap-2 rounded-full bg-card/95 backdrop-blur-xl border border-border/70 p-2 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.18)]">
                        {!initialData && (
                            <Button
                                type="button"
                                variant="outline"
                                disabled={isSubmitting}
                                onClick={form.handleSubmit((values) => onSubmit(values, true), handleFormInvalid)}
                                className="h-12 rounded-full px-4 text-xs font-extrabold"
                            >
                                <Plus className="h-4 w-4" />
                                Guardar y otro
                            </Button>
                        )}
                        <Button type="submit" disabled={isSubmitting} className="flex-1 h-12 rounded-full text-sm font-black">
                            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                            {isSubmitting ? "Guardando..." : initialData ? "Guardar cambios" : `Guardar ${typeLabel}`}
                        </Button>
                    </div>
                </form>
            </Form>

            <ConfirmAlertModal
                open={isDeleteDialogOpen}
                onOpenChange={setIsDeleteDialogOpen}
                variant="danger"
                title="¿Eliminar movimiento?"
                description="Esta acción no se puede deshacer. El saldo de tus cuentas se ajustará automáticamente."
                confirmLabel="Eliminar"
                onConfirm={async () => {
                    await deleteTransaction.mutateAsync(initialData.id)
                    if (onSuccess) onSuccess()
                    else router.back()
                }}
            />

            <PremiumCategoryPicker
                open={isCategoryPickerOpen}
                onOpenChange={setIsCategoryPickerOpen}
                categories={categories}
                selectedCategoryId={currentCategoryId}
                selectedSubcategoryId={currentSubcategoryId}
                recentCategoryIds={recentCategoryIds}
                type={activeTab === "INCOME" ? "INCOME" : "EXPENSE"}
                onSelect={(catId, subId) => {
                    form.setValue("categoryId", catId)
                    form.setValue("subcategoryId", subId || "")
                    setHasManualCategory(true)
                }}
            />

            <Dialog open={isCalculatorOpen} onOpenChange={setIsCalculatorOpen}>
                <DialogContent className="w-auto p-0 border-0 bg-transparent shadow-none">
                    <DialogTitle className="sr-only">Calculadora de monto</DialogTitle>
                    <PremiumCalculator
                        initialValue={currentAmount || "0"}
                        currencySymbol={currencySymbol}
                        accentClass="bg-primary hover:bg-primary/90 text-primary-foreground"
                        onConfirm={(val) => form.setValue("amount", val)}
                        onClose={() => setIsCalculatorOpen(false)}
                    />
                </DialogContent>
            </Dialog>
        </div>
    )
}
