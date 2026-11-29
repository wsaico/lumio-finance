"use client"

import { usePathname } from "next/navigation"
import { HelpButton } from "@/components/ui/help-button"
import { HELP_CONTENT, type HelpEntry, type HelpModule } from "@/lib/help-content"

// El orden importa: gana el primer prefijo que coincide. Inicio tiene su propio "?".
const ROUTES: [string, HelpModule][] = [
    ["/dashboard/transactions", "transactions"],
    ["/dashboard/money", "analysis"],
    ["/dashboard/accounts", "accounts"],
    ["/dashboard/business", "business"],
    ["/dashboard/budgets", "budgets"],
    ["/dashboard/savings-goals", "goals"],
    ["/dashboard/subscriptions", "subscriptions"],
    ["/dashboard/loans", "loans"],
    ["/dashboard/planning", "planning"],
    ["/dashboard/analysis", "analysis"],
    ["/dashboard/reports", "reports"],
    ["/dashboard/pending", "pending"],
    ["/dashboard/memory", "memory"],
    ["/dashboard/lumio-ai", "chat"],
    ["/dashboard/settings/exchange-rates", "rates"],
    ["/dashboard/settings", "settings"],
]

// Estas pantallas muestran el "?" dentro de su cabecera de color
const WITH_HERO = ["/dashboard/business", "/dashboard/accounts", "/dashboard/budgets", "/dashboard/money", "/dashboard/transactions"]

export function ModuleHelp({ hero = false }: { hero?: boolean }) {
    const pathname = usePathname()
    const match = ROUTES.find(([prefix]) => pathname?.startsWith(prefix))
    if (!match || hero !== WITH_HERO.includes(pathname || "")) return null
    const help: HelpEntry = HELP_CONTENT[match[1]]
    if (hero) {
        return <HelpButton {...help} className="h-9 w-9 bg-white text-primary shadow-xs" />
    }
    return (
        <div className="flex justify-end items-center gap-1 -mb-2">
            <span className="text-xs font-bold text-muted-foreground">¿Cómo funciona?</span>
            <HelpButton {...help} className="h-8 w-8 text-primary hover:bg-primary/10" />
        </div>
    )
}
