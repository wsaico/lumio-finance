"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { useEnabledCurrencies } from "@/hooks/useEnabledCurrencies"
import { CURRENCIES } from "@/lib/currencies"

export function EnableCurrencyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
    const { base, enabled, ready, save } = useEnabledCurrencies()
    const [search, setSearch] = useState("")
    const query = search.trim().toLowerCase()
    const list = CURRENCIES.filter((c) => `${c.code} ${c.name} ${c.region}`.toLowerCase().includes(query))

    const toggle = (code: string, on: boolean) => {
        const next = on ? [...enabled, code] : enabled.filter((c) => c !== code)
        if (next.length > 10) return toast.error("Puedes tener hasta 10 monedas")
        save.mutate(next, { onError: () => toast.error("No se pudo guardar la moneda") })
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[420px] rounded-[2rem]">
                <DialogTitle className="text-lg font-black">Habilitar moneda</DialogTitle>
                <p className="text-xs text-muted-foreground">
                    Cada moneda tiene su propia tarjeta. No se suman entre sí sin conversión.
                </p>
                <Input
                    aria-label="Buscar moneda"
                    placeholder="Buscar por país o código"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="rounded-full"
                />
                <ul className="max-h-[50vh] overflow-y-auto divide-y divide-border/60">
                    {list.map((currency) => (
                        <li key={currency.code} className="flex items-center gap-3 py-2.5">
                            <span className="h-9 w-12 rounded-xl bg-primary/10 text-primary text-xs font-black flex items-center justify-center shrink-0">
                                {currency.code}
                            </span>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-bold truncate">{currency.name}</p>
                                <p className="text-[11px] text-muted-foreground truncate">
                                    {currency.code === base ? "Tu moneda principal" : currency.region}
                                </p>
                            </div>
                            <Switch
                                aria-label={currency.name}
                                checked={enabled.includes(currency.code)}
                                disabled={!ready || currency.code === base || save.isPending}
                                onCheckedChange={(on) => toggle(currency.code, on)}
                            />
                        </li>
                    ))}
                </ul>
            </DialogContent>
        </Dialog>
    )
}
