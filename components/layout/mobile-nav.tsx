"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowLeftRight, Home, LayoutGrid, Wallet } from "lucide-react"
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
        { label: "Movimientos", icon: ArrowLeftRight, href: "/dashboard/transactions" },
        { label: "Cuentas", icon: Wallet, href: "/dashboard/accounts" },
        { label: "Más", icon: LayoutGrid, href: "/dashboard/more" },
    ]

    return (
        <nav
            aria-label="Navegación móvil"
            className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-safe pt-1 pointer-events-none lg:hidden"
        >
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

            </div>
        </nav>
    )
}
