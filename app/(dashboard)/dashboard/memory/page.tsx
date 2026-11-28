"use client"

import React, { useState, useMemo } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
    Plus,
    Search,
    CreditCard,
    Sparkles,
    ArrowDown,
    Trash2,
    HelpCircle,
    X,
    Loader2,
} from "lucide-react"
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
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { NotificationsPopover } from "@/components/layout/notifications-popover"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import type { MemoryRuleRecord } from "@/lib/server/bank-email-parser"

type MemoryFilter = "ALL" | "PERSONAL" | "BUSINESS" | "VENDOR" | "CARD_DIGITS" | "AMOUNT"

const CONDITION_FIELDS: { value: MemoryRuleRecord["conditionField"]; label: string }[] = [
    { value: "VENDOR", label: "Comercio / Negocio" },
    { value: "CARD_DIGITS", label: "Tarjeta (últimos dígitos)" },
    { value: "KEYWORD", label: "Palabra clave en el texto" },
    { value: "CATEGORY", label: "Categoría asignada al gasto" },
    { value: "TX_TYPE", label: "Tipo de transacción" },
    { value: "AMOUNT_GT", label: "Monto mayor a" },
    { value: "AMOUNT_LT", label: "Monto menor a" },
]

const SYSTEM_CATEGORY_OPTIONS = [
    "Apoyo a terceros",
    "Auto y movilidad",
    "Comida y bebidas",
    "Compras personales",
    "Cuidado personal",
    "Delivery",
    "Deporte y fitness",
    "Educación",
    "Hijos y familia",
    "Restaurantes",
    "Ropa",
    "Salidas y entretenimiento",
    "Salud",
    "Servicios y facturas",
    "Supermercado",
    "Vivienda",
    "Ahorro e inversión",
]

export default function CleverMemoryPage() {
    const queryClient = useQueryClient()
    const [filter, setFilter] = useState<MemoryFilter>("ALL")
    const [searchQuery, setSearchQuery] = useState("")
    const [modalOpen, setModalOpen] = useState(false)
    const [saving, setSaving] = useState(false)

    // Form state for "Enseña algo nuevo a Lumio" (Clever Screenshots 21-24)
    const [naturalPhrase, setNaturalPhrase] = useState("")
    const [conditionField, setConditionField] =
        useState<MemoryRuleRecord["conditionField"]>("VENDOR")
    const [conditionValue, setConditionValue] = useState("Uber")
    const [targetCategoryName, setTargetCategoryName] = useState("Salidas y entretenimiento")
    const [targetProfile, setTargetProfile] =
        useState<MemoryRuleRecord["targetProfile"]>("UNDEFINED")
    const [autoApply, setAutoApply] = useState(true)

    const { data } = useQuery({
        queryKey: ["memory-rules"],
        queryFn: async () => {
            const res = await fetch("/api/memory")
            if (!res.ok) return { rules: [] }
            return res.json()
        },
    })

    const rules: MemoryRuleRecord[] = Array.isArray(data?.rules) ? data.rules : []
    const activeRulesCount = rules.filter((r) => r.isActive).length

    const filteredRules = useMemo(() => {
        return rules.filter((r) => {
            if (filter === "PERSONAL" && r.targetProfile !== "PERSONAL") return false
            if (filter === "BUSINESS" && r.targetProfile !== "BUSINESS") return false
            if (filter === "VENDOR" && r.conditionField !== "VENDOR") return false
            if (filter === "CARD_DIGITS" && r.conditionField !== "CARD_DIGITS") return false
            if (
                filter === "AMOUNT" &&
                r.conditionField !== "AMOUNT_GT" &&
                r.conditionField !== "AMOUNT_LT"
            )
                return false

            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase()
                return (
                    r.naturalPhrase.toLowerCase().includes(q) ||
                    r.conditionValue.toLowerCase().includes(q) ||
                    r.targetCategoryName.toLowerCase().includes(q)
                )
            }
            return true
        })
    }, [rules, filter, searchQuery])

    const handlePhraseChange = async (text: string) => {
        setNaturalPhrase(text.slice(0, 300))
        if (text.trim().length < 4) return
        try {
            const res = await fetch("/api/memory", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "parse_preview",
                    phrase: text,
                }),
            })
            if (res.ok) {
                const { parsed } = await res.json()
                if (parsed) {
                    setConditionField(parsed.conditionField)
                    setConditionValue(parsed.conditionValue)
                    setTargetCategoryName(parsed.targetCategoryName)
                    setTargetProfile(parsed.targetProfile)
                }
            }
        } catch {
            // Keep manual values
        }
    }

    const handleSaveRule = async () => {
        if (!conditionValue.trim()) {
            toast.error("Completa el valor de la condición")
            return
        }
        setSaving(true)
        try {
            const res = await fetch("/api/memory", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    naturalPhrase,
                    conditionField,
                    conditionValue,
                    targetCategoryName,
                    targetProfile,
                    autoApply,
                }),
            })
            if (!res.ok) throw new Error("No se pudo guardar la regla")
            await queryClient.invalidateQueries({ queryKey: ["memory-rules"] })
            toast.success("Nueva regla guardada en tu Memoria 🧠")
            setModalOpen(false)
            setNaturalPhrase("")
        } catch (err: any) {
            toast.error(err?.message || "Error al guardar regla")
        } finally {
            setSaving(false)
        }
    }

    const handleToggleRule = async (id: string, isActive: boolean) => {
        await fetch("/api/memory", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "toggle_rule", id, isActive }),
        })
        await queryClient.invalidateQueries({ queryKey: ["memory-rules"] })
    }

    const handleDeleteRule = async (id: string) => {
        await fetch("/api/memory", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "delete_rule", id }),
        })
        await queryClient.invalidateQueries({ queryKey: ["memory-rules"] })
        toast.info("Regla eliminada de tu Memoria")
    }

    return (
        <div className="space-y-5 animate-in fade-in duration-300">
            {/* HERO BANNER (Clever Screenshot 25) */}
            <section className="rounded-[2rem] bg-primary text-primary-foreground p-6 sm:p-7 shadow-lg shadow-primary/15 space-y-5">
                <div className="flex items-center justify-between">
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                        Memoria
                    </h1>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setModalOpen(true)}
                            className="h-9 w-9 rounded-full bg-white text-foreground hover:bg-white/90 flex items-center justify-center shadow-xs cursor-pointer"
                            title="Crear regla"
                        >
                            <Plus className="h-4.5 w-4.5" />
                        </button>
                        <div className="bg-white text-foreground rounded-full h-9 w-9 flex items-center justify-center shadow-xs">
                            <NotificationsPopover />
                        </div>
                    </div>
                </div>

                {/* Inner White Hero Card: Tus reglas ordenan solas */}
                <div className="rounded-3xl bg-card text-foreground p-5 sm:p-6 space-y-4 shadow-sm">
                    <div className="space-y-1">
                        <h2 className="text-base sm:text-lg font-black text-foreground">
                            Tus reglas ordenan solas
                        </h2>
                        <p className="text-xs sm:text-sm text-muted-foreground">
                            Cada regla es una frase: <strong className="text-foreground">si dice esto, va aquí.</strong> Se aplican a los gastos nuevos que lleguen, sin que los toques.
                        </p>
                    </div>

                    <div className="pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                            <span className="px-3 py-1 rounded-full bg-primary/14 text-primary font-extrabold">
                                {activeRulesCount} {activeRulesCount === 1 ? "activa" : "activas"}
                            </span>
                            <span className="px-3 py-1 rounded-full bg-muted text-muted-foreground font-bold inline-flex items-center gap-1">
                                <Sparkles className="h-3 w-3" />0 sugerencias
                            </span>
                        </div>
                        <span className="text-muted-foreground font-semibold">
                            {rules.length} de 50
                        </span>
                    </div>
                </div>
            </section>

            {/* RULES LIST SECTION (Clever Screenshot 25) */}
            <div className="rounded-3xl bg-card border border-border/70 p-5 sm:p-6 space-y-5 shadow-xs">
                <div>
                    <h2 className="text-base font-black text-foreground">
                        Tus reglas{" "}
                        <span className="text-muted-foreground font-semibold">
                            · {rules.length}
                        </span>
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Se aplican a los gastos nuevos que lleguen
                    </p>
                </div>

                {/* Search + Filter Pills */}
                <div className="flex flex-col md:flex-row md:items-center gap-3">
                    <div className="relative flex-1 max-w-sm">
                        <Search className="h-4 w-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Buscar en tus reglas"
                            className="h-10 pl-9 rounded-full bg-muted/40 border-border/60 text-xs"
                        />
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                        {(
                            [
                                { id: "ALL", label: "Todas" },
                                { id: "PERSONAL", label: "Personal" },
                                { id: "BUSINESS", label: "Empresa" },
                                { id: "VENDOR", label: "Comercios" },
                                { id: "CARD_DIGITS", label: "Tarjetas" },
                                { id: "AMOUNT", label: "Montos" },
                            ] as const
                        ).map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setFilter(tab.id)}
                                className={cn(
                                    "px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-all shrink-0 cursor-pointer",
                                    filter === tab.id
                                        ? "bg-primary text-primary-foreground border-primary"
                                        : "bg-card text-muted-foreground border-border/70 hover:text-foreground"
                                )}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Rules Items */}
                <div className="divide-y divide-border/50">
                    {filteredRules.map((rule) => (
                        <div
                            key={rule.id}
                            className="py-3.5 flex items-center justify-between gap-4"
                        >
                            <div className="flex items-center gap-3.5 min-w-0">
                                <div className="h-10 w-10 rounded-2xl bg-sky-500/12 text-sky-600 flex items-center justify-center shrink-0">
                                    <CreditCard className="h-5 w-5" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-extrabold text-foreground truncate">
                                        {rule.naturalPhrase}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {rule.autoApply
                                            ? "Se aplica sin preguntar"
                                            : "Pide confirmación antes de guardar"}
                                        {rule.targetProfile !== "UNDEFINED" &&
                                            ` · Perfil ${rule.targetProfile === "BUSINESS" ? "Empresa" : "Personal"}`}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                                <Switch
                                    checked={rule.isActive}
                                    onCheckedChange={(val) => handleToggleRule(rule.id, val)}
                                />
                                <button
                                    type="button"
                                    onClick={() => handleDeleteRule(rule.id)}
                                    className="h-8 w-8 rounded-full hover:bg-rose-500/10 text-muted-foreground hover:text-rose-500 flex items-center justify-center transition-colors cursor-pointer"
                                    title="Eliminar regla"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="w-full py-3 rounded-full border border-border/80 hover:border-primary/50 hover:bg-primary/5 text-xs font-extrabold text-foreground transition-colors cursor-pointer"
                >
                    + Crear regla
                </button>
            </div>

            {/* MODAL: Enseña algo nuevo a Lumio (Clever Screenshots 21, 22, 23, 24) */}
            <Dialog open={modalOpen} onOpenChange={setModalOpen}>
                <DialogContent
                    showCloseButton={false}
                    className="sm:max-w-[680px] p-0 overflow-hidden rounded-[2rem] border border-border/70 shadow-2xl"
                >
                    <div className="p-6 space-y-5 max-h-[85vh] overflow-y-auto">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <DialogTitle className="text-xl font-black text-foreground">
                                    Enseña algo nuevo a Lumio
                                </DialogTitle>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    Dile cómo organizar automáticamente tus próximos gastos.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                className="h-8 w-8 rounded-full bg-muted/70 hover:bg-muted flex items-center justify-center text-muted-foreground cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {/* Natural Language Input */}
                        <div className="space-y-1.5">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                ¿QUÉ TE GUSTARÍA QUE LUMIO RECUERDE?
                            </label>
                            <div className="relative">
                                <textarea
                                    rows={2}
                                    value={naturalPhrase}
                                    onChange={(e) => handlePhraseChange(e.target.value)}
                                    placeholder="Cuando pague Uber, categorízalo como Transporte."
                                    className="w-full rounded-2xl border border-border/70 bg-muted/25 p-3.5 text-xs sm:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
                                />
                                <span className="absolute bottom-2.5 right-3 text-[10px] text-muted-foreground">
                                    {naturalPhrase.length}/300
                                </span>
                            </div>
                        </div>

                        {/* Structured Rule Preview ("Lumio entendió") */}
                        <div className="rounded-3xl border border-border/70 bg-muted/15 p-5 space-y-4">
                            <p className="text-xs font-black text-foreground">Lumio entendió</p>

                            {/* CUANDO */}
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    CUANDO
                                </label>
                                <Select
                                    value={conditionField}
                                    onValueChange={(v: any) => setConditionField(v)}
                                >
                                    <SelectTrigger className="h-11 rounded-2xl bg-card border-primary/40 font-semibold text-xs">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-2xl">
                                        {CONDITION_FIELDS.map((f) => (
                                            <SelectItem key={f.value} value={f.value}>
                                                {f.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                <div className="flex items-center gap-2">
                                    <span className="px-3 py-2 rounded-xl bg-muted text-xs font-bold text-muted-foreground shrink-0">
                                        {conditionField === "AMOUNT_GT"
                                            ? "mayor a"
                                            : conditionField === "AMOUNT_LT"
                                              ? "menor a"
                                              : conditionField === "CARD_DIGITS"
                                                ? "termina en"
                                                : "contiene"}
                                    </span>
                                    <Input
                                        value={conditionValue}
                                        onChange={(e) => setConditionValue(e.target.value)}
                                        placeholder={
                                            conditionField === "CARD_DIGITS" ? "1543" : "Uber"
                                        }
                                        className="h-10 rounded-xl bg-card text-xs font-semibold"
                                    />
                                </div>
                            </div>

                            <div className="flex justify-center">
                                <span className="h-7 w-7 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
                                    <ArrowDown className="h-3.5 w-3.5" />
                                </span>
                            </div>

                            {/* ENTONCES */}
                            <div className="space-y-3">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    ENTONCES
                                </label>
                                <Select
                                    value={targetCategoryName}
                                    onValueChange={setTargetCategoryName}
                                >
                                    <SelectTrigger className="h-11 rounded-2xl bg-card font-semibold text-xs">
                                        <SelectValue placeholder="Elegir categoría..." />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-2xl max-h-60">
                                        {SYSTEM_CATEGORY_OPTIONS.map((cat) => (
                                            <SelectItem key={cat} value={cat}>
                                                Categoría: {cat}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                {/* Profile Segmented Pill: Sin definir | Personal | Empresa */}
                                <div className="grid grid-cols-3 bg-muted/50 p-1 rounded-full border border-border/60">
                                    {(
                                        [
                                            { id: "UNDEFINED", label: "Sin definir" },
                                            { id: "PERSONAL", label: "Personal" },
                                            { id: "BUSINESS", label: "Empresa" },
                                        ] as const
                                    ).map((p) => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => setTargetProfile(p.id)}
                                            className={cn(
                                                "py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer",
                                                targetProfile === p.id
                                                    ? "bg-primary text-primary-foreground shadow-xs"
                                                    : "text-muted-foreground hover:text-foreground"
                                            )}
                                        >
                                            {p.label}
                                        </button>
                                    ))}
                                </div>

                                {/* Auto-apply toggle */}
                                <div className="rounded-2xl bg-card border border-border/60 p-3.5 flex items-center justify-between gap-3">
                                    <div>
                                        <p className="text-xs font-extrabold text-foreground">
                                            Aplicar automáticamente
                                        </p>
                                        <p className="text-[11px] text-muted-foreground">
                                            Lumio guarda el gasto sin preguntarte
                                        </p>
                                    </div>
                                    <Switch
                                        checked={autoApply}
                                        onCheckedChange={setAutoApply}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Footer Actions */}
                        <div className="grid grid-cols-2 gap-3 pt-1">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setModalOpen(false)}
                                className="h-11 rounded-full font-extrabold text-xs"
                            >
                                Cancelar
                            </Button>
                            <Button
                                type="button"
                                disabled={saving}
                                onClick={handleSaveRule}
                                className="h-11 rounded-full font-extrabold text-xs bg-primary text-primary-foreground shadow-md shadow-primary/20"
                            >
                                {saving ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    "Guardar"
                                )}
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
