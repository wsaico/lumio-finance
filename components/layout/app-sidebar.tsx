"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
    Home,
    Inbox,
    Wallet,
    CreditCard,
    PieChart,
    Tag,
    ArrowLeftRight,
    BellRing,
    Settings,
    Sparkles,
    Plus,
    Brain,
    ShieldCheck,
    MoreHorizontal,
    HandCoins,
    Target,
    BarChart3,
    FileSpreadsheet,
    Crown,
    LogOut,
    Layers,
} from "lucide-react"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { useUser } from "@/hooks/useUser"
import { createClient } from "@/lib/supabase/client"
import { performSafeSignOut } from "@/lib/auth-cleanup"

interface SidebarProps extends React.HTMLAttributes<HTMLDivElement> {
    variant?: "default" | "flat"
}

export function Sidebar({ className, variant = "default" }: SidebarProps) {
    const pathname = usePathname()
    const { profile, entitlements } = useUser()
    const queryClient = useQueryClient()

    const { data: emailSyncData } = useQuery({
        queryKey: ["email-sync-pending"],
        queryFn: async () => {
            const res = await fetch("/api/email-sync/scan")
            if (!res.ok) return { pending: [] }
            return res.json()
        },
        staleTime: 30_000,
    })

    const pendingCount = Array.isArray(emailSyncData?.pending)
        ? emailSyncData.pending.length
        : 0

    const handleLogout = async () => {
        await performSafeSignOut(createClient(), queryClient)
    }

    const routes = [
        { label: "Inicio", icon: Home, href: "/dashboard" },
        {
            label: "Por aprobar",
            icon: Inbox,
            href: "/dashboard/pending",
            badge: pendingCount > 0 ? pendingCount : undefined,
        },
        { label: "Dinero", icon: Wallet, href: "/dashboard/money" },
        { label: "Tarjetas", icon: CreditCard, href: "/dashboard/accounts" },
        { label: "Presupuestos", icon: PieChart, href: "/dashboard/budgets" },
        { label: "Categorías", icon: Tag, href: "/dashboard/settings/categories" },
        { label: "Movimientos", icon: ArrowLeftRight, href: "/dashboard/transactions" },
        { label: "Recordatorios", icon: BellRing, href: "/dashboard/subscriptions" },
        { label: "Memoria", icon: Brain, href: "/dashboard/memory" },
        { label: "Ajustes", icon: Settings, href: "/dashboard/settings" },
    ]

    const moreRoutes = [
        { label: "Préstamos", icon: HandCoins, href: "/dashboard/loans" },
        { label: "Metas de ahorro", icon: Target, href: "/dashboard/savings-goals" },
        { label: "Planificación", icon: Layers, href: "/dashboard/planning" },
        { label: "Análisis", icon: BarChart3, href: "/dashboard/analysis" },
        { label: "Reportes", icon: FileSpreadsheet, href: "/dashboard/reports" },
        {
            label: entitlements?.isTrial
                ? `Suscripción (${entitlements.trialDaysRemaining}d)`
                : entitlements?.isPremium
                  ? "Plan Premium"
                  : "Suscripción",
            icon: Crown,
            href: "/dashboard/billing",
        },
        ...(profile?.isAdmin
            ? [{ label: "Panel Admin", icon: ShieldCheck, href: "/dashboard/admin" }]
            : []),
    ]

    const isMoreActive = moreRoutes.some((r) => pathname?.startsWith(r.href))

    if (variant === "flat") {
        return (
            <div className={cn("flex flex-col h-full bg-card text-foreground p-4", className)}>
                <div className="flex items-center gap-3 px-2 py-3 mb-2 border-b border-border/60">
                    <div className="h-9 w-9 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center font-black text-base shadow-sm">
                        L
                    </div>
                    <div>
                        <p className="font-black text-sm leading-tight">Lumio Finance</p>
                        <p className="text-[11px] text-muted-foreground">Finanzas inteligentes</p>
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto space-y-1 py-1">
                    {[...routes, ...moreRoutes].map((route) => {
                        const isActive =
                            route.href === "/dashboard"
                                ? pathname === "/dashboard"
                                : route.href === "/dashboard/settings"
                                  ? pathname === "/dashboard/settings"
                                  : pathname?.startsWith(route.href)
                        const Icon = route.icon
                        return (
                            <Link
                                key={route.href}
                                href={route.href}
                                className={cn(
                                    "flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-sm font-bold transition-all",
                                    isActive
                                        ? "bg-primary/15 text-primary"
                                        : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                                )}
                            >
                                <span className="flex items-center gap-3">
                                    <Icon className="h-4.5 w-4.5" />
                                    <span>{route.label}</span>
                                </span>
                                {"badge" in route && typeof route.badge === "number" && route.badge > 0 ? (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-primary text-primary-foreground">
                                        {route.badge}
                                    </span>
                                ) : null}
                            </Link>
                        )
                    })}
                </div>
                <div className="pt-2 border-t border-border/60 space-y-2">
                    <Link
                        href="/dashboard/transactions/new"
                        className="flex items-center justify-center gap-2 rounded-2xl bg-primary text-primary-foreground py-2.5 px-4 font-extrabold text-xs shadow-md shadow-primary/20"
                    >
                        <Plus className="h-4 w-4" />
                        <span>Registrar movimiento</span>
                    </Link>
                    <Link
                        href="/dashboard/lumio-ai"
                        className="flex items-center justify-center gap-2 rounded-2xl border border-primary/30 bg-primary/8 text-primary py-2.5 px-4 font-extrabold text-xs"
                    >
                        <Sparkles className="h-4 w-4" />
                        <span>Hablar con Lumio AI</span>
                    </Link>
                    <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center justify-center gap-2 rounded-2xl border border-border/70 py-2.5 px-4 font-bold text-xs text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                        <LogOut className="h-4 w-4" />
                        <span>Cerrar sesión</span>
                    </button>
                </div>
            </div>
        )
    }

    const isAiActive = pathname?.startsWith("/dashboard/lumio-ai")

    return (
        <aside
            className={cn(
                "flex flex-col items-center justify-between py-4 px-2.5 w-[104px] h-screen select-none z-50",
                className
            )}
        >
            {/* Floating Vertical Pill Container (Clever Desktop Style) */}
            <div className="w-full flex-1 max-h-[calc(100vh-100px)] rounded-[2.25rem] bg-card border border-border/70 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.06)] py-3 px-1.5 flex flex-col items-center justify-between overflow-y-auto no-scrollbar">
                <div className="w-full space-y-1">
                    {routes.map((route) => {
                        const isActive =
                            route.href === "/dashboard"
                                ? pathname === "/dashboard"
                                : route.href === "/dashboard/settings"
                                  ? pathname === "/dashboard/settings"
                                  : pathname?.startsWith(route.href)
                        const Icon = route.icon

                        return (
                            <Link
                                key={route.href}
                                href={route.href}
                                className={cn(
                                    "group relative flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-[1.35rem] transition-all duration-200",
                                    isActive
                                        ? "bg-primary/14 text-primary font-extrabold"
                                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50 font-semibold"
                                )}
                            >
                                <div className="relative flex items-center justify-center">
                                    <Icon
                                        className={cn(
                                            "h-[18px] w-[18px] transition-transform duration-200",
                                            isActive
                                                ? "stroke-[2.4] text-primary scale-105"
                                                : "stroke-[1.9] group-hover:scale-105"
                                        )}
                                    />
                                    {route.badge ? (
                                        <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-black flex items-center justify-center shadow-xs">
                                            {route.badge}
                                        </span>
                                    ) : null}
                                </div>
                                <span className="text-[10px] leading-tight tracking-tight text-center truncate w-full">
                                    {route.label}
                                </span>
                            </Link>
                        )
                    })}

                    {/* Compact "Más" Menu for Loans, Goals, Planning, Analysis, Reports, Billing & Logout */}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button
                                type="button"
                                className={cn(
                                    "w-full group relative flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-[1.35rem] transition-all duration-200 cursor-pointer",
                                    isMoreActive
                                        ? "bg-primary/14 text-primary font-extrabold"
                                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50 font-semibold"
                                )}
                            >
                                <MoreHorizontal className="h-[18px] w-[18px]" />
                                <span className="text-[10px] leading-tight tracking-tight">
                                    Más
                                </span>
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            side="right"
                            align="end"
                            sideOffset={12}
                            className="w-56 rounded-2xl p-2 shadow-xl border-border/70"
                        >
                            <DropdownMenuLabel className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground px-2.5 py-1">
                                Módulos y Cuenta
                            </DropdownMenuLabel>
                            {moreRoutes.map((item) => {
                                const Icon = item.icon
                                return (
                                    <DropdownMenuItem
                                        key={item.href}
                                        asChild
                                        className="rounded-xl px-2.5 py-2 font-bold text-xs gap-2.5 cursor-pointer"
                                    >
                                        <Link href={item.href}>
                                            <Icon className="h-4 w-4 text-primary" />
                                            <span>{item.label}</span>
                                        </Link>
                                    </DropdownMenuItem>
                                )
                            })}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                onClick={handleLogout}
                                className="rounded-xl px-2.5 py-2 font-bold text-xs gap-2.5 text-rose-600 focus:text-rose-600 cursor-pointer"
                            >
                                <LogOut className="h-4 w-4" />
                                <span>Cerrar sesión</span>
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            {/* Registrar movimiento */}
            <Link
                href="/dashboard/transactions/new"
                title="Registrar movimiento"
                aria-label="Registrar movimiento"
                className="mt-3 h-14 w-14 rounded-full flex items-center justify-center bg-primary text-primary-foreground shadow-lg shadow-primary/30 hover:scale-105 transition-transform shrink-0"
            >
                <Plus className="h-6 w-6" />
            </Link>

            {/* Bottom Circular Lumio AI Avatar Button */}
            <Link
                href="/dashboard/lumio-ai"
                title="Lumio AI · Tu asistente financiero"
                className={cn(
                    "mt-3 relative h-14 w-14 rounded-full flex items-center justify-center border-2 transition-all duration-200 shadow-lg shrink-0 group",
                    isAiActive
                        ? "bg-primary text-primary-foreground border-primary shadow-primary/30 scale-105"
                        : "bg-card text-primary border-primary/25 hover:border-primary hover:scale-105 shadow-black/5"
                )}
            >
                <div
                    className={cn(
                        "h-10 w-10 rounded-full flex items-center justify-center transition-colors",
                        isAiActive
                            ? "bg-white/20 text-white"
                            : "bg-primary/12 text-primary group-hover:bg-primary group-hover:text-primary-foreground"
                    )}
                >
                    <Sparkles className="h-5 w-5" />
                </div>
                <span className="sr-only">Lumio AI</span>
            </Link>
        </aside>
    )
}
