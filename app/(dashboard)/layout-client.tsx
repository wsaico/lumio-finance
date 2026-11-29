"use client"

import { Sidebar } from "@/components/layout/app-sidebar"
import { MobileNav } from "@/components/layout/mobile-nav"
import { WelcomeWizard } from "@/components/onboarding/welcome-wizard"
import { GuidedTour } from "@/components/onboarding/guided-tour"
import { DemoModeBanner } from "@/components/layout/demo-mode-banner"
import { PinLockOverlay } from "@/components/security/pin-lock-overlay"
import { KeyboardShortcutsProvider } from "@/components/providers/keyboard-shortcuts-provider"
import { PWAInstallBanner } from "@/components/pwa/pwa-provider"
import { CaptureBar } from "@/components/capture/capture-bar"
import { cn } from "@/lib/utils"

export default function DashboardLayoutClient({
    children,
    shouldShowWizard,
}: {
    children: React.ReactNode
    shouldShowWizard: boolean
}) {
    return (
        <KeyboardShortcutsProvider>
            <div className="min-h-screen bg-[#F6F6F2] dark:bg-[#0E1016] text-foreground overflow-x-hidden selection:bg-primary/20 relative">
                <PinLockOverlay />
                <WelcomeWizard shouldShow={shouldShowWizard} />
                <GuidedTour />

                {/* Clever-Style Floating Pill Sidebar (Desktop) */}
                <div className="hidden lg:block">
                    <Sidebar className="fixed inset-y-0 left-0 z-50" />
                </div>

                <div className="flex flex-col min-h-screen relative w-full lg:pl-[108px]">
                    <main
                        className={cn(
                            "flex-1 px-3 sm:px-5 pt-3 sm:pt-5 pb-44 lg:px-7 lg:pb-28 max-w-[1360px] w-full mx-auto space-y-4 overflow-x-clip"
                        )}
                    >
                        <DemoModeBanner />
                        <PWAInstallBanner />
                        {children}
                    </main>
                </div>

                <CaptureBar />

                {/* Pestañas (móvil) */}
                <div className="lg:hidden">
                    <MobileNav />
                </div>
            </div>
        </KeyboardShortcutsProvider>
    )
}
