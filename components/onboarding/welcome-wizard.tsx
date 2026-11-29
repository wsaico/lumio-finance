"use client"

import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Check,
    Search,
    Plus,
    ShieldCheck,
    ArrowDown,
    Mail,
    Loader2,
    X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { PERU_BANK_EMAIL_CATALOG } from "@/lib/server/bank-email-parser"
import { useUser } from "@/hooks/useUser"
import { toast } from "sonner"
import { openGoogleAuthPopup, openOutlookAuthPopup } from "@/lib/google-popup"
import { FirstQuestions } from "@/components/onboarding/first-questions"

type CleverOnboardingStep = "QUESTIONS" | "BANKS" | "CONNECT_EMAIL" | "WELCOME_DASHBOARD"

export function WelcomeWizard({ shouldShow = false }: { shouldShow?: boolean }) {
    const router = useRouter()
    const queryClient = useQueryClient()
    const { user, mutateProfile } = useUser()

    const [open, setOpen] = useState(false)
    const [step, setStep] = useState<CleverOnboardingStep>("QUESTIONS")
    const [searchQuery, setSearchQuery] = useState("")
    const [selectedBanks, setSelectedBanks] = useState<string[]>([
        "bcp",
        "interbank",
        "bbva",
        "yape",
        "plin",
    ])
    const [customEmails, setCustomEmails] = useState<string[]>([])
    const [showCustomInput, setShowCustomInput] = useState(false)
    const [customEmailDraft, setCustomEmailDraft] = useState("")
    const [loading, setLoading] = useState(false)

    useEffect(() => {
        if (!user?.id) return
        const localKey = `kolqi_onboarding_done_${user.id}`
        const seen = typeof window !== "undefined" ? localStorage.getItem(localKey) : null
        if (shouldShow && !seen) {
            setOpen(true)
        }
    }, [shouldShow, user?.id])

    useEffect(() => {
        const reopen = () => {
            setStep("BANKS")
            setOpen(true)
        }
        window.addEventListener("kolqi:open-welcome-wizard", reopen)
        return () => window.removeEventListener("kolqi:open-welcome-wizard", reopen)
    }, [])

    const filteredBanks = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        if (!q) return PERU_BANK_EMAIL_CATALOG
        return PERU_BANK_EMAIL_CATALOG.filter(
            (b) =>
                b.name.toLowerCase().includes(q) ||
                b.shortName.toLowerCase().includes(q)
        )
    }, [searchQuery])

    const toggleBank = (id: string) => {
        setSelectedBanks((prev) =>
            prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id]
        )
    }

    const addCustomBankEmail = () => {
        const clean = customEmailDraft.trim()
        if (!clean || !clean.includes("@")) {
            toast.error("Ingresa un correo de banco válido")
            return
        }
        if (!customEmails.includes(clean)) {
            setCustomEmails((prev) => [...prev, clean])
        }
        setCustomEmailDraft("")
        setShowCustomInput(false)
        toast.success(`Correo ${clean} añadido`)
    }

    const handleConnectGoogleOrScan = async (provider: "gmail" | "outlook" | null) => {
        setLoading(true)
        try {
            if (provider === "outlook") {
                const res = await fetch("/api/auth/microsoft/connect", { method: "POST" })
                const data = await res.json().catch(() => ({}))
                if (!res.ok) {
                    // Sin conexión no se cierra la bienvenida: puede elegir Gmail o seguir sin conectar
                    toast.error(data.error || "Outlook aún no está disponible")
                    return
                }
                if (data.authUrl) await openOutlookAuthPopup(data.authUrl)
            }

            await fetch("/api/user/preferences", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    onboarding_completed: true,
                }),
            })

            if (provider === "gmail") {
                const res = await fetch("/api/auth/google/connect", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ scope: "gmail" }),
                })
                if (res.ok) {
                    const { authUrl } = await res.json()
                    if (authUrl) {
                        await openGoogleAuthPopup(authUrl)
                    }
                }
            }

            // Primer escaneo de los bancos elegidos
            await fetch("/api/email-sync/scan", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    selectedBanks,
                    customBankEmails: customEmails,
                }),
            })

            await queryClient.invalidateQueries({ queryKey: ["email-sync-pending"] })
            setStep("WELCOME_DASHBOARD")
        } catch (err: any) {
            toast.error(err?.message || "No se pudo completar la vinculación")
        } finally {
            setLoading(false)
        }
    }

    const finishOnboarding = async (openImportReview: boolean) => {
        if (user?.id && typeof window !== "undefined") {
            localStorage.setItem(`kolqi_onboarding_done_${user.id}`, "true")
        }
        await mutateProfile()
        setOpen(false)
        router.refresh()
        if (openImportReview && typeof window !== "undefined") {
            setTimeout(() => {
                window.dispatchEvent(new CustomEvent("kolqi:open-email-import-modal"))
            }, 200)
        }
    }

    const selectedBankObjects = PERU_BANK_EMAIL_CATALOG.filter((b) =>
        selectedBanks.includes(b.id)
    )

    return (
        <Dialog
            open={open}
            onOpenChange={(val) => {
                if (!val) finishOnboarding(false)
            }}
        >
            <DialogContent
                showCloseButton={false}
                className={cn(
                    "p-0 overflow-hidden gap-0 rounded-[2.25rem] border border-border/70 shadow-2xl bg-card",
                    step === "WELCOME_DASHBOARD" ? "sm:max-w-[780px]" : "sm:max-w-[460px]"
                )}
            >
                {step === "QUESTIONS" && <FirstQuestions onDone={() => setStep("BANKS")} />}

                {/* STEP 1: ¿Qué bancos usas? (Clever Screenshot 1) */}
                {step === "BANKS" && (
                    <div className="p-6 sm:p-8 space-y-5 text-center">
                        <div className="space-y-1.5">
                            <DialogTitle className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
                                ¿Qué <span className="text-primary">bancos</span> usas?
                            </DialogTitle>
                            <p className="text-xs sm:text-sm text-muted-foreground max-w-xs mx-auto leading-relaxed">
                                Selecciona los bancos que usas para que pueda registrar tus gastos por ti.
                            </p>
                        </div>

                        <div className="rounded-3xl border border-border/70 bg-muted/20 p-3 space-y-2.5 text-left">
                            <div className="relative">
                                <Search className="h-4 w-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <Input
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Busca el nombre de tu banco"
                                    className="h-10 pl-9 rounded-full bg-card border-border/60 text-xs"
                                />
                            </div>

                            <div className="max-h-[240px] overflow-y-auto space-y-2 pr-1">
                                {filteredBanks.map((bank) => {
                                    const checked = selectedBanks.includes(bank.id)
                                    return (
                                        <button
                                            key={bank.id}
                                            type="button"
                                            onClick={() => toggleBank(bank.id)}
                                            className={cn(
                                                "w-full flex items-center justify-between p-3 rounded-2xl border bg-card transition-all cursor-pointer",
                                                checked
                                                    ? "border-primary ring-1 ring-primary/25"
                                                    : "border-border/60 hover:border-primary/40"
                                            )}
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span
                                                    className="h-9 w-9 rounded-full flex items-center justify-center text-white font-black text-[11px] shrink-0 shadow-xs"
                                                    style={{ backgroundColor: bank.color }}
                                                >
                                                    {bank.shortName.slice(0, 4)}
                                                </span>
                                                <span className="font-bold text-sm text-foreground truncate">
                                                    {bank.name}
                                                </span>
                                            </div>
                                            <span
                                                className={cn(
                                                    "h-5 w-5 rounded-full border flex items-center justify-center shrink-0 transition-colors",
                                                    checked
                                                        ? "bg-primary border-primary text-primary-foreground"
                                                        : "border-muted-foreground/40"
                                                )}
                                            >
                                                {checked && <Check className="h-3 w-3 stroke-[3]" />}
                                            </span>
                                        </button>
                                    )
                                })}
                            </div>
                        </div>

                        {/* Manual Bank Email Fallback */}
                        <div className="space-y-2.5">
                            <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                                ¿Tu banco no aparece? Añade su correo manualmente para identificar tus gastos.
                            </p>

                            {showCustomInput ? (
                                <div className="flex items-center gap-2 max-w-xs mx-auto">
                                    <Input
                                        value={customEmailDraft}
                                        onChange={(e) => setCustomEmailDraft(e.target.value)}
                                        placeholder="alertas@tubanco.com"
                                        className="h-9 rounded-full text-xs"
                                    />
                                    <Button
                                        type="button"
                                        size="sm"
                                        onClick={addCustomBankEmail}
                                        className="rounded-full h-9 px-3.5 text-xs font-bold"
                                    >
                                        Añadir
                                    </Button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setShowCustomInput(true)}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-primary/40 text-primary text-xs font-extrabold hover:bg-primary/5 transition-colors cursor-pointer"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Añadir correo de banco
                                </button>
                            )}
                        </div>

                        <Button
                            type="button"
                            disabled={selectedBanks.length === 0 && customEmails.length === 0}
                            onClick={() => setStep("CONNECT_EMAIL")}
                            className="w-full h-12 rounded-full font-black text-sm tracking-wide uppercase bg-primary text-primary-foreground shadow-lg shadow-primary/25 cursor-pointer"
                        >
                            CONTINUAR
                        </Button>
                    </div>
                )}

                {/* STEP 2: ¡Casi listo! Vincula tu correo (Clever Screenshot 2) */}
                {step === "CONNECT_EMAIL" && (
                    <div className="p-6 sm:p-8 space-y-5 text-center">
                        <div className="space-y-1">
                            <DialogTitle className="text-2xl sm:text-3xl font-black tracking-tight text-foreground leading-tight">
                                ¡Casi listo!
                                <span className="block text-primary">Vincula tu correo</span>
                            </DialogTitle>
                            <p className="text-xs sm:text-sm text-muted-foreground max-w-xs mx-auto pt-1">
                                Kolqi detectará los correos de tus bancos para anotarlos por ti.
                            </p>
                        </div>

                        {/* 3 Trust Checkmarks */}
                        <div className="rounded-3xl bg-muted/30 border border-border/60 p-4 space-y-3 text-left">
                            {[
                                "Adiós a las anotaciones manuales",
                                "Solo leemos correos de gastos de tus bancos",
                                "Tus correos personales nunca se leen",
                            ].map((point) => (
                                <div key={point} className="flex items-start gap-2.5 text-xs sm:text-sm font-semibold text-foreground">
                                    <Check className="h-4 w-4 text-primary shrink-0 mt-0.5 stroke-[2.75]" />
                                    <span>{point}</span>
                                </div>
                            ))}
                        </div>

                        {/* Selected Banks Pills */}
                        <div className="space-y-2 text-left">
                            <p className="text-xs font-semibold text-muted-foreground">
                                Kolqi buscará los gastos de:
                            </p>
                            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                                {selectedBankObjects.map((bank) => (
                                    <span
                                        key={bank.id}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border bg-card text-xs font-bold shrink-0"
                                    >
                                        <span
                                            className="h-4 w-4 rounded-full text-[8px] font-black text-white flex items-center justify-center"
                                            style={{ backgroundColor: bank.color }}
                                        >
                                            {bank.shortName.slice(0, 2)}
                                        </span>
                                        {bank.shortName}
                                    </span>
                                ))}
                            </div>
                        </div>

                        {/* Gmail u Outlook / Hotmail */}
                        <div className="space-y-2.5 pt-1">
                            {([
                                { id: "gmail", label: "Continuar con Gmail" },
                                { id: "outlook", label: "Continuar con Outlook o Hotmail" },
                            ] as const).map((option) => (
                                <button
                                    key={option.id}
                                    type="button"
                                    disabled={loading}
                                    onClick={() => handleConnectGoogleOrScan(option.id)}
                                    className="w-full h-12 rounded-full border border-border bg-card hover:bg-muted/50 flex items-center justify-center gap-2.5 font-extrabold text-sm text-foreground shadow-xs transition-all cursor-pointer"
                                >
                                    {loading ? (
                                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                                    ) : (
                                        <Mail className="h-4 w-4 text-primary" />
                                    )}
                                    <span>{option.label}</span>
                                </button>
                            ))}

                            <button
                                type="button"
                                disabled={loading}
                                onClick={() => handleConnectGoogleOrScan(null)}
                                className="w-full h-12 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 flex items-center justify-center gap-2 font-extrabold text-sm shadow-md shadow-primary/20 transition-all cursor-pointer"
                            >
                                <span>Continuar sin conectar</span>
                            </button>
                        </div>

                        <div className="flex items-center justify-between pt-2 text-[11px] text-muted-foreground">
                            <button
                                type="button"
                                onClick={() => setStep("BANKS")}
                                className="font-bold hover:text-foreground cursor-pointer"
                            >
                                ← Cambiar bancos
                            </button>
                            <span className="inline-flex items-center gap-1">
                                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                                Lectura aislada y segura
                            </span>
                        </div>
                    </div>
                )}

                {/* STEP 3: ¡Bienvenido a tu Dashboard! (Clever Screenshot 4) */}
                {step === "WELCOME_DASHBOARD" && (
                    <div className="grid grid-cols-1 md:grid-cols-12 relative overflow-hidden">
                        <button
                            type="button"
                            onClick={() => finishOnboarding(true)}
                            className="absolute top-4 right-4 z-20 h-9 w-9 rounded-full bg-card/90 hover:bg-card flex items-center justify-center text-foreground shadow-md cursor-pointer"
                        >
                            <X className="h-4 w-4" />
                        </button>

                        {/* Left Visual Preview Panel */}
                        <div className="md:col-span-6 bg-gradient-to-br from-primary via-primary to-slate-900 p-6 sm:p-8 text-white flex flex-col justify-between gap-4">
                            <div className="flex items-center gap-2">
                                <span className="h-8 w-8 rounded-xl bg-white/20 flex items-center justify-center font-black">
                                    L
                                </span>
                                <span className="font-black text-lg tracking-tight">Kolqi</span>
                            </div>

                            <div className="space-y-3 my-auto">
                                <div className="rounded-2xl bg-white/12 border border-white/20 p-3.5 backdrop-blur-md">
                                    <div className="flex items-center justify-between text-xs text-white/80">
                                        <span>Presupuesto ejecutado</span>
                                        <span className="font-black text-white">72%</span>
                                    </div>
                                    <p className="text-lg font-black mt-1">
                                        S/ 1,764.00{" "}
                                        <span className="text-xs font-medium text-white/75">
                                            de S/ 2,450.00
                                        </span>
                                    </p>
                                </div>

                                <div className="rounded-2xl bg-white/12 border border-white/20 p-3.5 backdrop-blur-md">
                                    <p className="text-xs text-white/80">Gastos detectados en correo</p>
                                    <p className="text-lg font-black mt-0.5">
                                        10 movimientos listos para revisar
                                    </p>
                                </div>
                            </div>

                            <p className="text-[11px] text-white/75 font-semibold">
                                CEO de tus finanzas · Registro automático y Manos Libres
                            </p>
                        </div>

                        {/* Right Welcome Action Panel */}
                        <div className="md:col-span-6 p-6 sm:p-8 flex flex-col items-center justify-center text-center space-y-5 bg-card">
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-extrabold">
                                👋 ¡Hola! Soy Kolqi
                            </span>

                            <DialogTitle className="text-2xl sm:text-3xl font-black tracking-tight text-foreground leading-tight">
                                ¡Bienvenido a tu{" "}
                                <span className="text-primary underline decoration-primary/40">
                                    Dashboard!
                                </span>
                            </DialogTitle>

                            <div className="rounded-2xl bg-muted/40 border border-border/60 p-4 text-sm font-semibold text-foreground max-w-xs">
                                Yo anotaré <strong className="text-primary">todo</strong> por ti y todo lo podrás ir viendo{" "}
                                <strong className="text-primary">aquí</strong>.
                            </div>

                            <button
                                type="button"
                                onClick={() => finishOnboarding(true)}
                                className="h-14 w-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-xl shadow-primary/30 hover:scale-105 transition-transform cursor-pointer"
                                title="Ver transacciones detectadas"
                            >
                                <ArrowDown className="h-6 w-6 stroke-[2.75]" />
                            </button>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    )
}
