"use client"

import { useState } from "react"
import Link from "next/link"
import { Building2, User } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { useScope } from "@/hooks/useScope"
import { cn } from "@/lib/utils"

/** Personal o Empresa. Sin empresa creada, invita a crearla. */
export function ScopeSwitch() {
    const { scope, setScope, business } = useScope()
    const [ask, setAsk] = useState(false)

    const option = (value: "PERSONAL" | "BUSINESS", label: string, Icon: typeof User) => (
        <button
            type="button"
            aria-pressed={scope === value}
            onClick={() => (value === "BUSINESS" && !business ? setAsk(true) : setScope(value))}
            className={cn(
                "px-3 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer max-w-[160px]",
                scope === value ? "bg-action-gradient text-white shadow-sm" : "text-white/80 hover:text-white"
            )}
        >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{label}</span>
        </button>
    )

    return (
        <>
            <div role="group" aria-label="Finanzas personales o de empresa" className="inline-flex bg-black/25 p-1 rounded-full">
                {option("PERSONAL", "Personal", User)}
                {option("BUSINESS", business?.name || "Empresa", Building2)}
            </div>
            <Dialog open={ask} onOpenChange={setAsk}>
                <DialogContent className="sm:max-w-[360px] rounded-[2rem] text-center">
                    <span className="mx-auto h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                        <Building2 className="h-6 w-6" />
                    </span>
                    <DialogTitle className="text-lg font-black">Crea tu empresa primero</DialogTitle>
                    <p className="text-sm text-muted-foreground">
                        Así verás las finanzas de tu negocio aparte y podrás registrar sus gastos.
                    </p>
                    <Link
                        href="/dashboard/business"
                        onClick={() => setAsk(false)}
                        className="rounded-full bg-primary text-primary-foreground py-3 text-sm font-extrabold"
                    >
                        Crear empresa
                    </Link>
                </DialogContent>
            </Dialog>
        </>
    )
}
