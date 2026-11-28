"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
    Home,
    Wallet,
    CreditCard,
    ArrowLeftRight,
    Sparkles, Plus } from "lucide-react"
import { cn } from "@/lib/utils"

export function MobileNav() {
    const pathname = usePathname()

    if (
        pathname?.includes("/transactions/new") ||
        /\/dashboard\/transactions\/[^/]+$/.test(pathname || "")
    ) {
        return null
    }

    const tabs = [
        { label: "Inicio", icon: Home, href: "/dashboard" },
        { label: "Dinero", icon: Wallet, href: "/dashboard/money" },
        { label: "Tarjetas", icon: CreditCard, href: "/dashboard/accounts" },
        { label: "Movimient...", icon: ArrowLeftRight, href: "/dashboard/transactions" },
    ]

    const isAiActive = pathname?.startsWith("/dashboard/lumio-ai")

    return (
        <nav
            aria-label="Navegación móvil"
            className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-safe pt-1 pointer-events-none lg:hidden"
        >
            {(pathname === "/dashboard" || pathname === "/dashboard/transactions") && (
                <div className="max-w-md mx-auto flex justify-end pb-2.5">
                    <Link
                        href="/dashboard/transactions/new"
                        className="pointer-events-auto inline-flex items-center gap-2 h-12 px-5 rounded-full bg-primary text-primary-foreground text-sm font-black shadow-xl shadow-primary/30 active:scale-95"
                    >
                        <Plus className="h-5 w-5" />
                        Registrar
                    </Link>
                </div>
            )}
            <div className="max-w-md mx-auto flex items-center gap-2.5 pointer-events-auto">
                {/* 4-Tab Floating White Pill (Clever Mobile App Style) */}
                <div className="flex-1 flex items-center justify-between rounded-[2rem] bg-card/95 backdrop-blur-xl border border-border/70 p-1.5 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.14)]">
                    {tabs.map((tab) => {
                        const isActive =
                            tab.href === "/dashboard"
                                ? pathname === "/dashboard"
                                : pathname?.startsWith(tab.href)
                        const Icon = tab.icon

                        return (
                            <Link
                                key={tab.href}
                                href={tab.href}
                                className={cn(
                                    "flex-1 flex flex-col items-center justify-center gap-0.5 py-2 px-1.5 rounded-[1.5rem] transition-all min-w-0",
                                    isActive
                                        ? "bg-primary/14 text-primary font-extrabold"
                                        : "text-muted-foreground hover:text-foreground font-semibold"
                                )}
                            >
                                <Icon
                                    className={cn(
                                        "h-5 w-5",
                                        isActive ? "stroke-[2.4] text-primary" : "stroke-[1.9]"
                                    )}
                                />
                                <span className="text-[10.5px] leading-tight truncate max-w-full">
                                    {tab.label}
                                </span>
                            </Link>
                        )
                    })}
                </div>

                {/* Detached Right Circular Lumio AI Button (Clever Mobile App Style) */}
                <Link
                    href="/dashboard/lumio-ai"
                    aria-label="Abrir Lumio AI"
                    className={cn(
                        "h-14 w-14 rounded-full flex items-center justify-center border-2 shadow-[0_12px_28px_-6px_rgba(0,0,0,0.18)] transition-transform active:scale-95 shrink-0",
                        isAiActive
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-card/95 backdrop-blur-xl text-primary border-primary/25"
                    )}
                >
                    <div
                        className={cn(
                            "h-10 w-10 rounded-full flex items-center justify-center",
                            isAiActive ? "bg-white/20 text-white" : "bg-primary/14 text-primary"
                        )}
                    >
                        <Sparkles className="h-5 w-5" />
                    </div>
                </Link>
            </div>
        </nav>
    )
}
