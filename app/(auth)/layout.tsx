import { resolveBrand } from "@/lib/brand"
import React from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { getSystemBrandingAndPlans } from "@/lib/server/system-settings"

export default async function AuthLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const supabase = await createClient()
    const { settings } = await getSystemBrandingAndPlans(supabase)

    const brandColor = resolveBrand(settings.primary_color)
    const appName = settings.app_name || "Kolqi"

    return (
        <div
            className="min-h-screen w-full bg-[#F5F6FA] dark:bg-[#0F1015] flex flex-col justify-between p-4 md:p-8 relative overflow-hidden"
            style={{ "--brand": brandColor } as React.CSSProperties}
        >
            <div className="fixed -top-48 -left-48 w-[420px] h-[420px] rounded-full bg-primary/10 blur-[140px] pointer-events-none" />
            <div className="fixed -bottom-48 -right-48 w-[420px] h-[420px] rounded-full bg-primary/10 blur-[140px] pointer-events-none" />

            <header className="w-full max-w-5xl mx-auto flex items-center justify-between py-2 z-10">
                {/* Logotipo completo: en modo oscuro, letras y tapas blancas */}
                <Link href="/" aria-label={appName} className="flex items-center group">
                    <img src="/brand/kolqi-logo.svg" alt={appName} className="h-9 w-auto dark:hidden group-hover:scale-105 transition-transform" />
                    <img src="/brand/kolqi-logo-white.svg" alt={appName} className="h-9 w-auto hidden dark:block group-hover:scale-105 transition-transform" />
                </Link>

                <Link
                    href="/"
                    className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                >
                    Volver al inicio
                </Link>
            </header>

            <main className="w-full max-w-[420px] mx-auto my-auto z-10 py-6">
                {children}
            </main>

            <footer className="w-full max-w-5xl mx-auto text-center py-4 text-xs text-muted-foreground z-10">
                <p>
                    © {new Date().getFullYear()} {appName}
                </p>
            </footer>
        </div>
    )
}
