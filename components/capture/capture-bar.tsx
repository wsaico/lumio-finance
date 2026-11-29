"use client"

import { useRef } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Keyboard, MessageCircle, Mic, ScanLine } from "lucide-react"
import { toast } from "sonner"
import { PENDING_SCAN_KEY, RECEIPT_ACCEPT, receiptToDataUrl } from "@/lib/capture/media"
import { useSettingsStore } from "@/hooks/useSettingsStore"

/** Barra fija de captura: dictar, escribir, escanear y chat. La misma en todas las pantallas. */
export function CaptureBar() {
    const pathname = usePathname() || ""
    const router = useRouter()
    const fileRef = useRef<HTMLInputElement>(null)
    const scanEnabled = useSettingsStore((s) => s.enableAIReceiptScanning)

    // En las pantallas de registro y chat estorbaría
    if (pathname.startsWith("/dashboard/transactions/") || pathname.startsWith("/dashboard/lumio-ai")) {
        return null
    }

    const scan = async (file: File) => {
        try {
            sessionStorage.setItem(PENDING_SCAN_KEY, await receiptToDataUrl(file))
            router.push("/dashboard/transactions/new?capture=scan")
        } catch (error: any) {
            toast.error(error?.message || "No se pudo abrir el archivo")
        }
    }

    const item = "flex flex-col items-center gap-0.5 min-w-[54px] text-[11px] font-bold text-muted-foreground hover:text-primary cursor-pointer"

    return (
        <div className="fixed inset-x-0 bottom-[84px] lg:bottom-5 lg:pl-[108px] z-30 px-3 pointer-events-none">
            <div className="pointer-events-auto max-w-md mx-auto flex items-center gap-2 rounded-full bg-card/95 backdrop-blur-xl border border-primary/35 p-1.5 pr-3 shadow-[0_14px_36px_-10px_rgba(60,40,160,0.35)]">
                <Link
                    href="/dashboard/transactions/new?capture=voice"
                    className="flex-1 flex items-center gap-3 min-w-0"
                >
                    <span className="h-12 w-12 rounded-full bg-highlight text-highlight-foreground flex items-center justify-center shrink-0 shadow-md shadow-highlight/30">
                        <Mic className="h-5 w-5" />
                    </span>
                    <span className="text-sm font-extrabold text-foreground truncate">Dicta un gasto</span>
                </Link>
                <Link href="/dashboard/transactions/new" className={item}>
                    <Keyboard className="h-5 w-5 text-foreground" />
                    Escribir
                </Link>
                {/* Ajustes › Transacciones › Escáner de comprobantes con IA (igual que en la app) */}
                {scanEnabled && (
                    <button type="button" onClick={() => fileRef.current?.click()} className={item}>
                        <ScanLine className="h-5 w-5 text-foreground" />
                        Escanear
                    </button>
                )}
                <Link href="/dashboard/lumio-ai" className={item}>
                    <MessageCircle className="h-5 w-5 text-foreground" />
                    Chat
                </Link>
                <input
                    ref={fileRef}
                    type="file"
                    accept={RECEIPT_ACCEPT}
                    className="hidden"
                    onChange={(event) => {
                        const file = event.target.files?.[0]
                        event.target.value = ""
                        if (file) scan(file)
                    }}
                />
            </div>
        </div>
    )
}
