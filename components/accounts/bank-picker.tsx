"use client"

import { useState } from "react"
import { Building2, Check, ChevronDown, Search, Smartphone, TrendingUp } from "lucide-react"
import { Input } from "@/components/ui/input"
import { BANK_PRESETS, type BankPreset } from "@/lib/banks"
import { getRegionByCountry } from "@/lib/regions"
import { cn } from "@/lib/utils"

const fold = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

const TYPE_ICON = { BANK: Building2, DIGITAL: Smartphone, INVESTMENT: TrendingUp, CUSTOM: Building2 }
const TYPE_NAME = { BANK: "Banco", DIGITAL: "Billetera", INVESTMENT: "Inversión", CUSTOM: "Otra entidad" }

/** Insignia con el color y las siglas de la entidad (no usamos sus logotipos). */
export function BankBadge({ name, color, className }: { name: string; color: string; className?: string }) {
    const words = name.replace(/^banco (de |del )?/i, "").split(/\s+/).filter(Boolean)
    const initials = words.length > 1 ? words[0][0] + words[1][0] : (words[0] || "?").slice(0, name.length <= 4 ? 4 : 2)
    return (
        <span
            aria-hidden
            className={cn("h-9 w-9 rounded-xl flex items-center justify-center text-[10px] font-black text-white shrink-0 uppercase", className)}
            // Se oscurece un poco para que las siglas se lean también sobre amarillos
            style={{ background: `color-mix(in oklab, ${color} 86%, black)` }}
        >
            {initials}
        </span>
    )
}

export function findBank(name: string) {
    return BANK_PRESETS.find((b) => fold(b.name) === fold(name.trim()))
}

export function BankPicker({
    value,
    countryCode,
    preferDigital,
    onChange,
}: {
    value: string
    countryCode: string
    preferDigital: boolean
    onChange: (name: string) => void
}) {
    const [open, setOpen] = useState(false)
    const [search, setSearch] = useState("")
    const region = getRegionByCountry(countryCode)
    const query = fold(search.trim())
    const matches = BANK_PRESETS.filter((b) => fold(b.name).includes(query))
    const local = matches.filter((b) => b.countries.includes(region.code))
    const global = matches.filter((b) => b.countries.includes("GLOBAL") && !local.includes(b))
    const others = matches.filter((b) => !local.includes(b) && !global.includes(b))
    const wanted = preferDigital ? "DIGITAL" : "BANK"
    const byType = (a: BankPreset, b: BankPreset) => Number(b.type === wanted) - Number(a.type === wanted)
    const groups = [
        { title: region.name, banks: [...local].sort(byType) },
        { title: "Internacionales", banks: global },
        { title: "Otros países", banks: others },
    ].filter((group) => group.banks.length > 0)
    const selected = findBank(value)

    const choose = (name: string) => {
        onChange(name)
        setSearch("")
        setOpen(false)
    }

    return (
        <div>
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                className="w-full h-12 rounded-xl border border-input flex items-center gap-2.5 px-2 text-left cursor-pointer hover:border-primary/50"
            >
                {value ? <BankBadge name={value} color={selected?.color || "#64748B"} className="h-8 w-8" /> : null}
                <span className={cn("flex-1 truncate text-sm font-bold", !value && "text-muted-foreground font-normal pl-1")}>
                    {value || "Elige tu banco o billetera"}
                </span>
                <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} />
            </button>

            {open && (
                <div className="mt-1.5 rounded-2xl border border-border bg-popover shadow-md">
                    <div className="relative p-2 border-b border-border/60">
                        <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            autoFocus
                            aria-label="Buscar banco o billetera"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Busca tu banco"
                            className="h-9 pl-9 rounded-xl text-sm"
                        />
                    </div>
                    <div className="max-h-56 overflow-y-auto p-1.5">
                        {groups.map((group) => (
                            <div key={group.title}>
                                <p className="px-2 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    {group.title}
                                </p>
                                {group.banks.map((bank) => {
                                    const Icon = TYPE_ICON[bank.type]
                                    return (
                                        <button
                                            key={bank.id}
                                            type="button"
                                            onClick={() => choose(bank.name)}
                                            className="w-full flex items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-muted cursor-pointer"
                                        >
                                            <BankBadge name={bank.name} color={bank.color} />
                                            <span className="flex-1 min-w-0">
                                                <span className="block text-sm font-bold truncate">{bank.name}</span>
                                                <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                                    <Icon className="h-3 w-3" />
                                                    {TYPE_NAME[bank.type]}
                                                </span>
                                            </span>
                                            {selected?.id === bank.id && <Check className="h-4 w-4 text-primary" />}
                                        </button>
                                    )
                                })}
                            </div>
                        ))}
                        {search.trim() && !findBank(search) && (
                            <button
                                type="button"
                                onClick={() => choose(search.trim())}
                                className="w-full rounded-xl px-2 py-2 text-left text-sm font-bold text-primary hover:bg-muted cursor-pointer"
                            >
                                Usar «{search.trim()}»
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
