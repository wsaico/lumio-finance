"use client"

import { useState } from "react"
import { ArrowLeft, Camera, Check, ChevronRight, Loader2, Mail, MessageCircle, Mic } from "lucide-react"
import { toast } from "sonner"
import { DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { useSettingsStore } from "@/hooks/useSettingsStore"
import { useFormat } from "@/hooks/useFormat"
import { REGIONS, getRegionByCountry } from "@/lib/regions"
import { getCurrencyName, getCurrencySymbol } from "@/lib/currencies"
import {
    CAPTURE_WAYS,
    GOALS,
    HABITS,
    SAVE_SHARE,
    buildSetup,
    habitMessage,
    matchCountries,
    monthlyFor,
    suggestBudget,
    type GoalKind,
    type Habit,
} from "@/lib/onboarding"
import { cn } from "@/lib/utils"

const WAY_ICONS = { email: Mail, voice: Mic, scan: Camera, chat: MessageCircle }
const TITLES = ["¿Has usado apps de finanzas antes?", "Cuéntanos de ti", "¿Tienes una meta?", "¿Quieres un límite de gasto?"]

/** Las primeras preguntas: arman el perfil, una meta y un presupuesto si el usuario quiere. */
export function FirstQuestions({ onDone }: { onDone: () => void }) {
    const store = useSettingsStore()
    const { formatMoney } = useFormat()
    const [step, setStep] = useState(0)
    const [habit, setHabit] = useState<Habit | null>(null)
    // El país del navegador manda: un dato viejo del perfil no debe imponer otra moneda
    const [country, setCountry] = useState(() => {
        try {
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
            const byTz = REGIONS.find((r) => r.timezone === tz)
            if (byTz) return byTz.code
        } catch {}
        return store.countryCode || "PE"
    })
    const [picking, setPicking] = useState(false)
    const [query, setQuery] = useState("")
    const [income, setIncome] = useState("")
    const [goal, setGoal] = useState<GoalKind>("EMERGENCY")
    const [goalAmount, setGoalAmount] = useState("")
    const [goalMonths, setGoalMonths] = useState(12)
    const [wantsBudget, setWantsBudget] = useState(true)
    const [budget, setBudget] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)

    const region = getRegionByCountry(country)
    const currency = region.currencyCode
    const countries = matchCountries(REGIONS, query)
    const incomeValue = Number(income) || 0
    const suggestion = suggestBudget(incomeValue)
    const budgetValue = budget !== null ? Number(budget) || 0 : suggestion?.amount || 0
    const goalValue = Number(goalAmount) || 0

    const canContinue =
        step === 0 ? habit !== null : step === 2 ? goal === "NONE" || goalValue > 0 : step === 3 ? !wantsBudget || budgetValue > 0 : true

    const finish = async () => {
        setSaving(true)
        try {
            const today = new Intl.DateTimeFormat("en-CA", { timeZone: region.timezone }).format(new Date())
            const setup = buildSetup(
                {
                    habit,
                    country: region.code,
                    currency,
                    timezone: region.timezone,
                    income: incomeValue,
                    goal,
                    goalAmount: goalValue,
                    goalMonths,
                    wantsBudget,
                    budgetAmount: budgetValue,
                },
                today
            )
            const send = async (url: string, method: string, body: unknown) => {
                const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
                if (!res.ok) {
                    const data = await res.json().catch(() => ({}))
                    throw new Error(data.details || data.error || "No se pudo guardar")
                }
            }
            await send("/api/user/preferences", "PATCH", setup.preferences)
            store.setCountryCode(region.code)
            store.setCurrencyCode(currency)
            store.setTimezone(region.timezone)
            store.setNumberFormat(region.numberFormat)
            // Presupuesto y meta son opcionales: si fallan (p. ej. sin plan), se avisa y se sigue
            const extras = await Promise.allSettled([
                setup.budget ? send("/api/budgets", "POST", setup.budget) : null,
                setup.goal ? send("/api/savings-goals", "POST", setup.goal) : null,
            ])
            const failed = extras.filter((r) => r.status === "rejected")
            if (failed.length > 0) {
                toast.info("Tu perfil quedó listo", {
                    description: "El presupuesto o la meta puedes crearlos luego desde su sección.",
                })
            }
            onDone()
        } catch (error: any) {
            toast.error(error.message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="space-y-5 p-6 sm:p-8">
            <div className="space-y-3">
                <div className="flex gap-1.5">
                    {TITLES.map((title, index) => (
                        <span key={title} className={cn("h-1.5 flex-1 rounded-full", index <= step ? "bg-primary bg-brand-gradient" : "bg-muted")} />
                    ))}
                </div>
                <DialogTitle className="text-2xl font-black tracking-tight text-foreground">{TITLES[step]}</DialogTitle>
            </div>

            {step === 0 && (
                <div className="space-y-3">
                    {HABITS.map((option) => (
                        <button
                            key={option.id}
                            type="button"
                            aria-pressed={habit === option.id}
                            onClick={() => setHabit(option.id)}
                            className={cn(
                                "flex w-full items-center gap-3 rounded-2xl border-2 p-3.5 text-left cursor-pointer",
                                habit === option.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"
                            )}
                        >
                            <span className="flex-1">
                                <span className="block text-sm font-extrabold text-foreground">{option.title}</span>
                                <span className="block text-xs text-muted-foreground">{option.detail}</span>
                            </span>
                            {habit === option.id && <Check className="h-5 w-5 text-primary" />}
                        </button>
                    ))}
                    {habit && (
                        <div className="space-y-3 rounded-3xl bg-primary bg-brand-gradient p-4 text-white animate-in fade-in">
                            <p className="text-sm font-bold">{habitMessage(habit)}</p>
                            <div className="grid grid-cols-2 gap-2">
                                {CAPTURE_WAYS.map((way) => {
                                    const Icon = WAY_ICONS[way.id]
                                    return (
                                        <div key={way.id} className="rounded-2xl bg-white/15 p-2.5">
                                            <Icon className="mb-1 h-4 w-4" />
                                            <p className="text-xs font-extrabold">{way.title}</p>
                                            <p className="text-[11px] text-white/80">{way.detail}</p>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {step === 1 && (
                <div className="space-y-4">
                    <div className="space-y-1.5">
                        <p className="text-xs font-bold text-muted-foreground">¿Dónde vives?</p>
                        {/* Un solo selector: el país define la moneda, no hay que elegirla aparte */}
                        <button
                            type="button"
                            aria-expanded={picking}
                            onClick={() => {
                                setPicking(!picking)
                                setQuery("")
                            }}
                            className={cn(
                                "flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left cursor-pointer",
                                picking ? "border-primary" : "border-border hover:border-primary/40"
                            )}
                        >
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary bg-brand-gradient text-xs font-black text-white">
                                {region.code}
                            </span>
                            <span className="flex-1">
                                <span className="block text-sm font-extrabold text-foreground">{region.name}</span>
                                <span className="block text-xs text-muted-foreground">
                                    {getCurrencyName(currency)} ({getCurrencySymbol(currency)})
                                </span>
                            </span>
                            <span className="text-xs font-extrabold text-primary">{picking ? "Cerrar" : "Cambiar"}</span>
                        </button>
                        {picking && (
                            <div className="space-y-1 rounded-2xl border border-border p-1.5">
                                <Input
                                    autoFocus
                                    aria-label="Buscar país"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder="Buscar país"
                                    className="h-10 rounded-xl"
                                />
                                <div className="max-h-56 overflow-y-auto">
                                    {countries.map((r) => (
                                        <button
                                            key={r.code}
                                            type="button"
                                            onClick={() => {
                                                setCountry(r.code)
                                                setPicking(false)
                                            }}
                                            className={cn(
                                                "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left cursor-pointer hover:bg-muted",
                                                r.code === country && "bg-primary/10"
                                            )}
                                        >
                                            <span
                                                className={cn(
                                                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-black",
                                                    r.code === country ? "bg-primary text-white" : "bg-muted text-muted-foreground"
                                                )}
                                            >
                                                {r.code}
                                            </span>
                                            <span className="flex-1 text-sm font-bold text-foreground">{r.name}</span>
                                            <span className="text-xs text-muted-foreground">
                                                {getCurrencySymbol(r.currencyCode)} {r.currencyCode}
                                            </span>
                                        </button>
                                    ))}
                                    {countries.length === 0 && <p className="p-2 text-xs text-muted-foreground">No encontramos ese país.</p>}
                                </div>
                            </div>
                        )}
                    </div>
                    <label className="block space-y-1.5">
                        <span className="text-xs font-bold text-muted-foreground">¿Cuánto ganas al mes? (opcional)</span>
                        <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-muted-foreground">{getCurrencySymbol(currency)}</span>
                            <Input
                                inputMode="decimal"
                                type="number"
                                min="0"
                                value={income}
                                onChange={(e) => setIncome(e.target.value)}
                                placeholder="0.00"
                                className="h-14 rounded-2xl pl-12 text-xl font-black"
                            />
                        </div>
                        <span className="block text-[11px] text-muted-foreground">Solo sirve para sugerirte un presupuesto. No se comparte.</span>
                    </label>
                </div>
            )}

            {step === 2 && (
                <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                        {GOALS.map((g) => (
                            <button
                                key={g.id}
                                type="button"
                                onClick={() => setGoal(g.id)}
                                className={cn(
                                    "rounded-full px-3.5 py-2 text-xs font-extrabold cursor-pointer",
                                    goal === g.id ? "bg-primary bg-brand-gradient text-white" : "bg-muted text-muted-foreground"
                                )}
                            >
                                {g.title}
                            </button>
                        ))}
                    </div>
                    {goal !== "NONE" && (
                        <div className="space-y-3">
                            <label className="block space-y-1.5">
                                <span className="text-xs font-bold text-muted-foreground">¿Cuánto necesitas?</span>
                                <div className="relative">
                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-muted-foreground">{getCurrencySymbol(currency)}</span>
                                    <Input
                                        aria-label={`Monto de la meta en ${currency}`}
                                        inputMode="decimal"
                                        type="number"
                                        min="0"
                                        value={goalAmount}
                                        onChange={(e) => setGoalAmount(e.target.value)}
                                        placeholder="0.00"
                                        className="h-12 rounded-2xl pl-12 text-lg font-black"
                                    />
                                </div>
                            </label>
                            <div className="flex gap-2">
                                {[6, 12, 24].map((months) => (
                                    <button
                                        key={months}
                                        type="button"
                                        onClick={() => setGoalMonths(months)}
                                        className={cn(
                                            "flex-1 rounded-2xl border-2 py-2 text-xs font-extrabold cursor-pointer",
                                            goalMonths === months ? "border-primary bg-primary/5 text-primary" : "border-border text-muted-foreground"
                                        )}
                                    >
                                        En {months} meses
                                    </button>
                                ))}
                            </div>
                            {goalValue > 0 && (
                                <p className="rounded-2xl bg-muted/60 px-4 py-3 text-xs font-semibold text-foreground">
                                    Necesitas apartar <strong>{formatMoney(monthlyFor(goalValue, goalMonths), currency)}</strong> al mes.
                                </p>
                            )}
                        </div>
                    )}
                </div>
            )}

            {step === 3 && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/50 p-3.5">
                        <span>
                            <span className="block text-sm font-extrabold text-foreground">Límite mensual de gasto</span>
                            <span className="block text-xs text-muted-foreground">Te avisamos cuando te acerques</span>
                        </span>
                        <Switch aria-label="Límite mensual de gasto" checked={wantsBudget} onCheckedChange={setWantsBudget} />
                    </div>
                    {wantsBudget && (
                        <>
                            <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-muted-foreground">{getCurrencySymbol(currency)}</span>
                                <Input
                                    aria-label={`Límite del mes en ${currency}`}
                                    inputMode="decimal"
                                    type="number"
                                    min="0"
                                    value={budget ?? (suggestion ? String(suggestion.amount) : "")}
                                    onChange={(e) => setBudget(e.target.value)}
                                    placeholder="0.00"
                                    className="h-14 rounded-2xl pl-12 text-xl font-black"
                                />
                            </div>
                            {suggestion && (
                                <p className="text-xs text-muted-foreground">
                                    Sugerido: tu ingreso de {formatMoney(incomeValue, currency)} menos el {SAVE_SHARE * 100}% para
                                    ahorrar ({formatMoney(suggestion.saving, currency)}).
                                </p>
                            )}
                        </>
                    )}
                </div>
            )}

            <div className="flex gap-2.5">
                {step > 0 && (
                    <Button type="button" variant="outline" onClick={() => setStep(step - 1)} className="h-11 rounded-full px-5 font-bold">
                        <ArrowLeft className="mr-1 h-4 w-4" /> Atrás
                    </Button>
                )}
                <Button
                    type="button"
                    disabled={!canContinue || saving}
                    onClick={() => (step < TITLES.length - 1 ? setStep(step + 1) : finish())}
                    className="h-11 flex-1 rounded-full font-extrabold"
                >
                    {saving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                    ) : step < TITLES.length - 1 ? (
                        <>Continuar <ChevronRight className="ml-1 h-4 w-4" /></>
                    ) : (
                        "Listo, seguir"
                    )}
                </Button>
            </div>
        </div>
    )
}
