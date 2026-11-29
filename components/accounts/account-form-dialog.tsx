"use client"

import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { CreditCard, Loader2, X } from "lucide-react"
import { toast } from "sonner"
import { BankBadge, BankPicker, findBank } from "@/components/accounts/bank-picker"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useEnabledCurrencies } from "@/hooks/useEnabledCurrencies"
import { useScope } from "@/hooks/useScope"
import { useUser } from "@/hooks/useUser"
import { PICKABLE_COLORS, resolveCardColors } from "@/lib/card-brands"
import { getCurrencySymbol } from "@/lib/currencies"
import { cn } from "@/lib/utils"

export type AccountFormType = "BANK" | "CREDIT_CARD" | "DIGITAL" | "CASH"

const TYPE_LABELS: Record<string, string> = {
    BANK: "Cuenta bancaria",
    CREDIT_CARD: "Tarjeta de crédito",
    DIGITAL: "Billetera digital",
    CASH: "Efectivo",
    INVESTMENT: "Inversión",
}

const LABEL = "text-[10px] font-bold uppercase tracking-wider text-muted-foreground"

const toNumber = (value: string) => Number(value.replace(",", ".")) || 0
const day = (value: string) => {
    const n = Number(value)
    return n >= 1 && n <= 31 ? n : undefined
}

function FormSelect({
    label,
    value,
    options,
    onChange,
    className,
}: {
    label: string
    value: string
    options: { value: string; label: string }[]
    onChange: (value: string) => void
    className?: string
}) {
    return (
        <div className={cn("space-y-1", className)}>
            <p className={LABEL}>{label}</p>
            <Select value={value} onValueChange={onChange}>
                <SelectTrigger aria-label={label} className="w-full h-10 rounded-xl text-sm font-bold">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                    {options.map((option) => (
                        <SelectItem key={option.value} value={option.value} className="rounded-lg">
                            {option.label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    )
}

/** Alta y edición de cuentas. La vista previa cambia mientras se escribe. */
export function AccountFormDialog({
    account,
    defaultType,
    onClose,
}: {
    /** null = cuenta nueva */
    account: any | null
    defaultType: AccountFormType
    onClose: () => void
}) {
    const queryClient = useQueryClient()
    const { profile } = useUser()
    const { base, enabled } = useEnabledCurrencies()
    const editing = Boolean(account)
    const active = useScope()
    const [owner, setOwner] = useState<string>(account?.profileScope || active.scope)

    const [name, setName] = useState<string>(account?.name || "")
    const [type, setType] = useState<string>(account?.accountType || defaultType)
    const [bank, setBank] = useState<string>(account?.bankName || "")
    const [currency, setCurrency] = useState<string>(account?.currencyCode || "")
    const [lastFour, setLastFour] = useState<string>(account?.lastFourDigits || "")
    const [color, setColor] = useState<string>(
        PICKABLE_COLORS.includes(account?.color?.toLowerCase()) ? account.color.toLowerCase() : ""
    )
    const [balance, setBalance] = useState("")
    const [limit, setLimit] = useState<string>(account?.creditLimit ? String(account.creditLimit) : "")
    const [debt, setDebt] = useState<string>(account?.usedBalance ? String(Math.abs(account.usedBalance)) : "")
    const [closingDay, setClosingDay] = useState<string>(account?.closingDay ? String(account.closingDay) : "")
    const [paymentDay, setPaymentDay] = useState<string>(account?.paymentDueDay ? String(account.paymentDueDay) : "")
    const [network, setNetwork] = useState<string>(account?.cardNetwork || "VISA")
    const [saving, setSaving] = useState(false)

    const isCredit = type === "CREDIT_CARD"
    const code = currency || base
    const bankName = type === "CASH" ? "" : bank
    const preset = findBank(bankName)
    const title = name.trim() || bankName || (type === "CASH" ? "Efectivo" : "Tu tarjeta")
    const storedColor = color || preset?.color.toLowerCase() || "#0ea5e9"
    const colors = resolveCardColors({ name: title, bankName, color: storedColor })
    const amount = isCredit ? Math.max(0, toNumber(limit) - toNumber(debt)) : editing ? Number(account.currentBalance || 0) : toNumber(balance)
    const money = (value: number) =>
        `${getCurrencySymbol(code)} ${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

    const save = async () => {
        setSaving(true)
        try {
            const res = await fetch(editing ? `/api/accounts/${account.id}` : "/api/accounts", {
                method: editing ? "PATCH" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: name.trim() || bankName || (type === "CASH" ? "Efectivo" : TYPE_LABELS[type]),
                    type,
                    currency: code,
                    bankName,
                    color: storedColor,
                    profileScope: owner,
                    icon: type === "DIGITAL" ? "smartphone" : type === "CASH" ? "wallet" : "credit-card",
                    ...(lastFour ? { lastFourDigits: lastFour } : {}),
                    // El saldo solo se pone al crear: después lo mueven los movimientos
                    ...(!editing && !isCredit ? { balance: toNumber(balance) } : {}),
                    ...(isCredit
                        ? {
                              creditLimit: toNumber(limit),
                              usedBalance: toNumber(debt),
                              closingDay: day(closingDay),
                              paymentDueDay: day(paymentDay),
                              cardNetwork: network,
                          }
                        : {}),
                }),
            })
            if (!res.ok) {
                const problem = await res.json().catch(() => null)
                throw new Error(problem?.error || "No se pudo guardar la tarjeta o cuenta")
            }
            await queryClient.invalidateQueries({ queryKey: ["accounts"] })
            await queryClient.invalidateQueries({ queryKey: ["transactions", "overview"] })
            toast.success(editing ? "Cuenta actualizada" : "Tarjeta o cuenta añadida")
            onClose()
        } catch (error: any) {
            toast.error(error?.message || "Error al guardar")
        } finally {
            setSaving(false)
        }
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                showCloseButton={false}
                className="sm:max-w-[760px] max-h-[92vh] overflow-y-auto p-0 rounded-[2rem] border border-border/70 shadow-2xl"
            >
                <div className="grid grid-cols-1 md:grid-cols-12 p-6 gap-6">
                    <div className="md:col-span-5 space-y-4 md:sticky md:top-6 self-start w-full">
                        <div
                            className="relative h-48 rounded-3xl overflow-hidden text-white shadow-lg"
                            style={{ background: `linear-gradient(135deg, ${colors.base} 0%, ${colors.deep} 100%)` }}
                        >
                            <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 280 175" preserveAspectRatio="none">
                                <path d="M 196 0 C 168 65, 230 112, 180 175 L 280 175 L 280 0 Z" fill={colors.wave} opacity="0.7" />
                            </svg>
                            <div className="relative h-full p-4 flex flex-col justify-between">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="font-black truncate">{title}</p>
                                        <p className="text-[11px] font-semibold text-white/90 truncate">
                                            {TYPE_LABELS[type]} · {code}
                                        </p>
                                    </div>
                                    {bankName ? (
                                        <BankBadge name={bankName} color={preset?.color || colors.base} className="ring-2 ring-white/50" />
                                    ) : (
                                        <CreditCard className="h-5 w-5 shrink-0" />
                                    )}
                                </div>
                                <div>
                                    <p className="text-[11px] text-white/85">{isCredit ? "Disponible" : "Saldo"}</p>
                                    <p className="text-2xl font-black tabular-nums">{money(amount)}</p>
                                    {isCredit && <p className="text-[11px] font-semibold">Deuda: {money(toNumber(debt))}</p>}
                                </div>
                                <div className="flex items-center justify-between text-[11px] font-bold">
                                    <span className="tracking-widest">•••• {lastFour || "••••"}</span>
                                    <span>
                                        {isCredit
                                            ? [network, closingDay && `Cierre ${closingDay}`, paymentDay && `Pago ${paymentDay}`]
                                                  .filter(Boolean)
                                                  .join(" · ")
                                            : bankName}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <p className={LABEL}>Color</p>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    aria-pressed={!color}
                                    onClick={() => setColor("")}
                                    className={cn(
                                        "h-8 px-3 rounded-full border border-border text-[11px] font-bold cursor-pointer",
                                        !color && "ring-2 ring-offset-2 ring-foreground"
                                    )}
                                >
                                    Del banco
                                </button>
                                {PICKABLE_COLORS.map((hex) => (
                                    <button
                                        key={hex}
                                        type="button"
                                        aria-label={`Color ${hex}`}
                                        aria-pressed={color === hex}
                                        onClick={() => setColor(hex)}
                                        className={cn(
                                            "h-8 w-8 rounded-full transition-transform cursor-pointer",
                                            color === hex && "ring-2 ring-offset-2 ring-foreground scale-110"
                                        )}
                                        style={{ backgroundColor: hex }}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="md:col-span-7 space-y-4">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <DialogTitle className="text-xl font-black">
                                    {editing ? "Editar tarjeta o cuenta" : "Añadir tarjeta o cuenta"}
                                </DialogTitle>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    La tarjeta de al lado se va completando con lo que escribas.
                                </p>
                            </div>
                            <button
                                type="button"
                                aria-label="Cerrar"
                                onClick={onClose}
                                className="h-8 w-8 rounded-full bg-muted/70 flex items-center justify-center text-muted-foreground cursor-pointer shrink-0"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <label className="block space-y-1">
                            <span className={LABEL}>Nombre</span>
                            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Visa de viajes" className="h-10 rounded-xl" />
                        </label>

                        <div className="grid grid-cols-2 gap-3">
                            <FormSelect
                                label="Tipo"
                                value={type}
                                onChange={setType}
                                options={["BANK", "CREDIT_CARD", "DIGITAL", "CASH", ...(type === "INVESTMENT" ? ["INVESTMENT"] : [])].map(
                                    (value) => ({ value, label: TYPE_LABELS[value] })
                                )}
                            />
                            <FormSelect
                                label="Moneda"
                                value={code}
                                onChange={setCurrency}
                                options={Array.from(new Set([...enabled, code])).map((value) => ({
                                    value,
                                    label: `${value} (${getCurrencySymbol(value)})`,
                                }))}
                            />
                        </div>

                        {active.business && (
                            <FormSelect
                                label="Pertenece a"
                                value={owner}
                                onChange={setOwner}
                                options={[
                                    { value: "PERSONAL", label: "Personal" },
                                    { value: "BUSINESS", label: active.business.name },
                                ]}
                            />
                        )}

                        {type !== "CASH" && (
                            <div className="space-y-1">
                                <p className={LABEL}>Banco o billetera</p>
                                <BankPicker
                                    value={bank}
                                    countryCode={profile?.country_code || "PE"}
                                    preferDigital={type === "DIGITAL"}
                                    onChange={setBank}
                                />
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-3">
                            {type !== "CASH" && (
                                <label className="block space-y-1">
                                    <span className={LABEL}>Últimos 4 dígitos</span>
                                    <Input
                                        inputMode="numeric"
                                        maxLength={4}
                                        value={lastFour}
                                        onChange={(e) => setLastFour(e.target.value.replace(/\D/g, "").slice(0, 4))}
                                        placeholder="4156"
                                        className="h-10 rounded-xl font-mono"
                                    />
                                </label>
                            )}
                            {!isCredit && !editing && (
                                <label className="block space-y-1">
                                    <span className={LABEL}>Saldo actual</span>
                                    <Input inputMode="decimal" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="0.00" className="h-10 rounded-xl" />
                                </label>
                            )}
                        </div>

                        {isCredit && (
                            <div className="grid grid-cols-2 gap-3">
                                <label className="block space-y-1">
                                    <span className={LABEL}>Línea de crédito</span>
                                    <Input inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="5000" className="h-10 rounded-xl" />
                                </label>
                                <label className="block space-y-1">
                                    <span className={LABEL}>Deuda actual</span>
                                    <Input inputMode="decimal" value={debt} onChange={(e) => setDebt(e.target.value)} placeholder="0.00" className="h-10 rounded-xl" />
                                </label>
                                <label className="block space-y-1">
                                    <span className={LABEL}>Día de corte</span>
                                    <Input inputMode="numeric" maxLength={2} value={closingDay} onChange={(e) => setClosingDay(e.target.value.replace(/\D/g, ""))} placeholder="20" className="h-10 rounded-xl" />
                                </label>
                                <label className="block space-y-1">
                                    <span className={LABEL}>Día de pago</span>
                                    <Input inputMode="numeric" maxLength={2} value={paymentDay} onChange={(e) => setPaymentDay(e.target.value.replace(/\D/g, ""))} placeholder="5" className="h-10 rounded-xl" />
                                </label>
                                <FormSelect
                                    label="Marca"
                                    className="col-span-2"
                                    value={network}
                                    onChange={setNetwork}
                                    options={["VISA", "MASTERCARD", "AMEX", "DINERS"].map((value) => ({ value, label: value }))}
                                />
                            </div>
                        )}

                        <div className="flex items-center justify-end gap-2.5 pt-2">
                            <Button type="button" variant="outline" onClick={onClose} className="rounded-full font-bold text-xs px-5">
                                Cancelar
                            </Button>
                            <Button type="button" disabled={saving} onClick={save} className="rounded-full font-extrabold text-xs px-6">
                                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar"}
                            </Button>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}
