"use client"

import { useState } from "react"
import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowLeftRight, Loader2, Paperclip, Repeat, Trash2, X } from "lucide-react"
import { format } from "date-fns"
import { toast } from "sonner"
import { CategoryField } from "@/components/transactions/category-field"
import { CategoryIcon } from "@/components/icons/category-icon"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PremiumDatePicker } from "@/components/ui/premium-date-picker"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAccounts } from "@/hooks/useAccounts"
import { useCategories } from "@/hooks/useCategories"
import { useEnabledCurrencies } from "@/hooks/useEnabledCurrencies"
import { useScope } from "@/hooks/useScope"
import { getCurrencySymbol } from "@/lib/currencies"
import { scopeOfMovement } from "@/lib/finance/scope"
import { DOCUMENT_KINDS, documentKind } from "@/lib/receipt"
import { cn } from "@/lib/utils"

const LABEL = "text-[10px] font-bold uppercase tracking-wider text-muted-foreground"

type TxType = "EXPENSE" | "INCOME" | "TRANSFER"

const TYPES: { id: TxType; label: string }[] = [
    { id: "EXPENSE", label: "Gasto" },
    { id: "INCOME", label: "Ingreso" },
    { id: "TRANSFER", label: "Transferencia" },
]

function Choice({
    label,
    value,
    placeholder,
    options,
    onChange,
}: {
    label: string
    value: string
    placeholder?: string
    options: { value: string; label: string }[]
    onChange: (value: string) => void
}) {
    return (
        <div className="space-y-1 min-w-0">
            <p className={LABEL}>{label}</p>
            <Select value={value} onValueChange={onChange}>
                <SelectTrigger aria-label={label} className="w-full h-10 rounded-xl text-xs font-bold">
                    <SelectValue placeholder={placeholder} />
                </SelectTrigger>
                <SelectContent className="rounded-xl max-h-60">
                    {options.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                            {option.label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    )
}

/**
 * Detalle editable de un movimiento. Fijo a la derecha en escritorio: el
 * contenido se desplaza y Guardar queda siempre a la vista.
 */
export function TransactionDetail({
    transaction,
    onClose,
    onDelete,
}: {
    transaction: any
    onClose: () => void
    onDelete: (id: string) => void
}) {
    const queryClient = useQueryClient()
    const { accounts } = useAccounts()
    const { expense, income } = useCategories()
    const { enabled } = useEnabledCurrencies()
    const { business } = useScope()
    const meta = transaction.metadata || {}

    const [type, setType] = useState<TxType>(transaction.transactionType === "INCOME" ? "INCOME" : transaction.transactionType === "TRANSFER" ? "TRANSFER" : "EXPENSE")
    const [amount, setAmount] = useState(String(Math.abs(Number(transaction.amount || 0))))
    const [currency, setCurrency] = useState<string>(transaction.currencyCode || "PEN")
    const [date, setDate] = useState<Date>(new Date(transaction.transactionDate || transaction.date || Date.now()))
    const [accountId, setAccountId] = useState<string>(transaction.accountId || "")
    const [destinationId, setDestinationId] = useState<string>(transaction.transferToAccountId || "")
    const [categoryId, setCategoryId] = useState<string>(
        transaction.expenseCategoryId || transaction.incomeCategoryId || transaction.category?.id || ""
    )
    const [description, setDescription] = useState<string>(transaction.description || "")
    const [notes, setNotes] = useState<string>(transaction.notes || "")
    const [owner, setOwner] = useState<string>(scopeOfMovement(transaction, new Set()))
    const [kind, setKind] = useState<string>(documentKind(meta) || "")
    const [number, setNumber] = useState<string>(transaction.documentNumber || meta.operationNumber || "")
    const [supplier, setSupplier] = useState<string>(transaction.supplier || "")
    const [installments, setInstallments] = useState<string>(String(meta.installments || 1))
    const [ruleId, setRuleId] = useState<string | null>(transaction.recurringRuleId || null)
    const [busy, setBusy] = useState(false)

    const account = accounts?.find((a: any) => a.id === accountId)
    const isCardExpense = type === "EXPENSE" && account?.accountType === "CREDIT_CARD"
    // Los préstamos, metas y pagos programados se gestionan en su propio módulo
    const locked = Boolean(transaction.loanId || transaction.savingsGoalId || meta.loanId)
    const categories = type === "INCOME" ? income || [] : expense || []
    const numberLabel = DOCUMENT_KINDS.find((k) => k.value === kind)?.number || "N° de operación o comprobante"
    const total = Number(amount) || 0

    const refresh = () => queryClient.invalidateQueries()

    const request = async (url: string, init: RequestInit) => {
        const res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.details || data.error || "No se pudo guardar")
        return data
    }

    const run = async (action: () => Promise<void>) => {
        setBusy(true)
        try {
            await action()
        } catch (error: any) {
            toast.error(error.message)
        } finally {
            setBusy(false)
        }
    }

    const save = () =>
        run(async () => {
            if (!(total > 0)) throw new Error("Ingresa un monto mayor a 0")
            if (type !== "TRANSFER" && !categoryId) throw new Error("Elige una categoría")
            const tags: string[] = (transaction.tags || []).filter((t: string) => t !== "Personal" && t !== "Empresa")
            await request("/api/transactions", {
                method: "PATCH",
                body: JSON.stringify({
                    id: transaction.id,
                    type,
                    amount: total,
                    currency,
                    date: date.toISOString(),
                    accountId,
                    ...(type === "TRANSFER" ? { transferToAccountId: destinationId } : { categoryId }),
                    description: description.trim() || transaction.description,
                    notes: notes.trim(),
                    // Se conservan las demás etiquetas
                    tags: [...tags, owner === "BUSINESS" ? "Empresa" : "Personal"],
                    metadata: {
                        ...meta,
                        profileScope: owner,
                        documentKind: kind || undefined,
                        documentNumber: number.trim(),
                        supplier: supplier.trim(),
                        installments: isCardExpense && Number(installments) > 1 ? Number(installments) : null,
                    },
                }),
            })
            await refresh()
            toast.success("Movimiento actualizado")
            onClose()
        })

    const repeat = (frequency: string) =>
        run(async () => {
            const data = await request("/api/transactions/repeat", {
                method: "POST",
                body: JSON.stringify({ id: transaction.id, frequency }),
            })
            setRuleId(data.ruleId)
            await refresh()
            toast.success("Quedó en Suscripciones y programados")
        })

    const stopRepeating = () =>
        run(async () => {
            await request(`/api/transactions/repeat?id=${transaction.id}`, { method: "DELETE" })
            setRuleId(null)
            await refresh()
            toast.success("Ya no se repite")
        })

    const accountOptions = (accounts || []).map((a: any) => ({ value: a.id, label: `${a.name} (${a.currencyCode})` }))

    return (
        <aside
            aria-label="Editar movimiento"
            className="fixed inset-y-0 right-0 z-50 w-full sm:w-[390px] flex flex-col bg-card border-l border-border/80 shadow-2xl lg:sticky lg:top-4 lg:z-10 lg:h-[calc(100vh-2rem)] lg:w-[370px] lg:shrink-0 lg:rounded-3xl lg:border lg:shadow-sm"
        >
            <header className="flex items-center gap-3 p-4 border-b border-border/60">
                <span
                    className="h-10 w-10 rounded-full flex items-center justify-center shrink-0"
                    style={{
                        backgroundColor: `${transaction.category?.color || "#0032A8"}18`,
                        color: transaction.category?.color || "#0032A8",
                    }}
                >
                    <CategoryIcon name={transaction.category?.icon || "sparkles"} className="h-5 w-5" />
                </span>
                <div className="flex-1 min-w-0">
                    <h2 className="text-sm font-black truncate">{description || "Movimiento"}</h2>
                    <p className="text-[11px] text-muted-foreground truncate">
                        {getCurrencySymbol(currency)} {total.toFixed(2)} · {format(date, "dd/MM/yyyy")}
                    </p>
                </div>
                <button type="button" aria-label="Cerrar" onClick={onClose} className="h-8 w-8 rounded-full hover:bg-muted flex items-center justify-center cursor-pointer">
                    <X className="h-4 w-4" />
                </button>
            </header>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {locked && (
                    <p className="rounded-2xl bg-tint-peach text-[#7A2E00] dark:text-[#FFB08A] p-3 text-xs font-bold">
                        Pertenece a un préstamo o meta: cámbialo desde su módulo para no descuadrar los saldos.
                    </p>
                )}

                <div role="group" aria-label="Tipo" className="grid grid-cols-3 bg-muted/60 p-1 rounded-full">
                    {TYPES.map((option) => (
                        <button
                            key={option.id}
                            type="button"
                            aria-pressed={type === option.id}
                            onClick={() => setType(option.id)}
                            className={cn(
                                "py-2 rounded-full text-[11px] font-extrabold cursor-pointer",
                                type === option.id ? "bg-brand-gradient text-white" : "text-muted-foreground"
                            )}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>

                <div className="grid grid-cols-5 gap-2">
                    <label className="col-span-3 space-y-1 block">
                        <span className={LABEL}>Monto</span>
                        <Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-10 rounded-xl font-black" />
                    </label>
                    <div className="col-span-2">
                        <Choice
                            label="Moneda"
                            value={currency}
                            onChange={setCurrency}
                            options={Array.from(new Set([...enabled, currency])).map((c) => ({ value: c, label: `${c} (${getCurrencySymbol(c)})` }))}
                        />
                    </div>
                </div>

                <PremiumDatePicker label="Fecha" value={date} onChange={setDate} />

                <Choice label={type === "TRANSFER" ? "Sale de" : "Cuenta"} value={accountId} onChange={setAccountId} options={accountOptions} />
                {type === "TRANSFER" ? (
                    <Choice
                        label="Llega a"
                        value={destinationId}
                        placeholder="Elige la cuenta de destino"
                        onChange={setDestinationId}
                        options={accountOptions.filter((a) => a.value !== accountId)}
                    />
                ) : (
                    <div className="space-y-1">
                        <p className={LABEL}>Categoría</p>
                        <CategoryField
                            size="compact"
                            categories={categories}
                            value={categoryId}
                            type={type === "INCOME" ? "INCOME" : "EXPENSE"}
                            onChange={setCategoryId}
                        />
                    </div>
                )}

                <label className="space-y-1 block">
                    <span className={LABEL}>Comercio o concepto</span>
                    <Input value={description} onChange={(e) => setDescription(e.target.value)} className="h-10 rounded-xl text-xs font-bold" />
                </label>

                {/* Solo tiene sentido elegir si existe una empresa */}
                {business && (
                    <Choice
                        label="Pertenece a"
                        value={owner}
                        onChange={setOwner}
                        options={[
                            { value: "PERSONAL", label: "Personal" },
                            { value: "BUSINESS", label: business.name },
                        ]}
                    />
                )}

                <fieldset className="space-y-2 rounded-2xl border border-border/60 p-3">
                    <legend className="px-1 text-xs font-black">Comprobante</legend>
                    <Choice label="Tipo" value={kind} placeholder="Sin comprobante" onChange={setKind} options={DOCUMENT_KINDS.map((k) => ({ value: k.value, label: k.label }))} />
                    <label className="space-y-1 block">
                        <span className={LABEL}>{numberLabel}</span>
                        <Input value={number} onChange={(e) => setNumber(e.target.value)} className="h-10 rounded-xl text-xs font-mono" />
                    </label>
                    <label className="space-y-1 block">
                        <span className={LABEL}>Emisor o destinatario</span>
                        <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} className="h-10 rounded-xl text-xs" />
                    </label>
                    {transaction.attachmentUrl && (
                        <a href={transaction.attachmentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-extrabold text-primary">
                            <Paperclip className="h-3.5 w-3.5" />
                            Ver archivo adjunto
                        </a>
                    )}
                </fieldset>

                <label className="space-y-1 block">
                    <span className={LABEL}>Notas</span>
                    <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Añade una nota..." className="h-10 rounded-xl text-xs" />
                </label>

                <fieldset className="space-y-3 rounded-2xl border border-border/60 p-3">
                    <legend className="px-1 text-xs font-black">Más opciones</legend>
                    {isCardExpense && (
                        <div className="space-y-1">
                            <Choice
                                label="Cuotas"
                                value={installments}
                                onChange={setInstallments}
                                options={["1", "2", "3", "6", "12", "18", "24"].map((n) => ({
                                    value: n,
                                    label: n === "1" ? "En una sola cuota" : `${n} cuotas de ${getCurrencySymbol(currency)} ${(total / Number(n)).toFixed(2)}`,
                                }))}
                            />
                            <p className="text-[11px] text-muted-foreground">Queda anotado como referencia; el gasto sigue contando completo en su mes.</p>
                        </div>
                    )}

                    {ruleId ? (
                        <div className="flex items-center justify-between gap-2">
                            <Link href="/dashboard/subscriptions" className="inline-flex items-center gap-1.5 text-xs font-extrabold text-primary">
                                <Repeat className="h-3.5 w-3.5" />
                                Se repite · ver suscripción
                            </Link>
                            <button type="button" disabled={busy} onClick={stopRepeating} className="text-xs font-extrabold text-muted-foreground cursor-pointer">
                                Dejar de repetir
                            </button>
                        </div>
                    ) : type !== "TRANSFER" ? (
                        <Choice
                            label="Convertir en suscripción"
                            value=""
                            placeholder="No se repite"
                            onChange={repeat}
                            options={[
                                { value: "WEEKLY", label: "Cada semana" },
                                { value: "MONTHLY", label: "Cada mes" },
                                { value: "YEARLY", label: "Cada año" },
                            ]}
                        />
                    ) : null}

                    {type !== "TRANSFER" && (
                        <button
                            type="button"
                            onClick={() => setType("TRANSFER")}
                            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-primary cursor-pointer"
                        >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                            Pasar a transferencia entre mis cuentas
                        </button>
                    )}
                </fieldset>
            </div>

            <footer className="flex items-center gap-2 p-4 border-t border-border/60">
                <Button type="button" variant="outline" aria-label="Eliminar movimiento" disabled={busy || locked} onClick={() => onDelete(transaction.id)} className="text-rose-600 border-rose-500/30">
                    <Trash2 className="h-4 w-4" />
                </Button>
                <Button type="button" disabled={busy || locked} onClick={save} className="flex-1 h-11 font-extrabold text-xs">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar cambios"}
                </Button>
            </footer>
        </aside>
    )
}
