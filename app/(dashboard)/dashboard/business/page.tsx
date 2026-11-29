"use client"

import { CategoryBadge } from "@/components/transactions/category-field"
import { useState } from "react"
import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, Building2, FolderInput, Info, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { ModuleHelp } from "@/components/layout/module-help"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { useCategories } from "@/hooks/useCategories"
import { useBusiness, useScope } from "@/hooks/useScope"

const MAX_CATEGORIES = 5

export default function BusinessPage() {
    const queryClient = useQueryClient()
    const { data: business, isLoading } = useBusiness()
    const { setScope } = useScope()
    const { expense } = useCategories()
    const [name, setName] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const [migrating, setMigrating] = useState(false)
    const [chosen, setChosen] = useState<string[]>([])
    const value = name ?? business?.name ?? ""

    const send = async (method: "PUT" | "POST", body: unknown) => {
        const res = await fetch("/api/business", {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || "No se pudo guardar")
        return data
    }

    const run = async (action: () => Promise<void>) => {
        setSaving(true)
        try {
            await action()
        } catch (error: any) {
            toast.error(error.message)
        } finally {
            setSaving(false)
        }
    }

    const save = () =>
        run(async () => {
            const created = !business
            await send("PUT", { name: value })
            await queryClient.invalidateQueries({ queryKey: ["business"] })
            setName(null)
            toast.success(created ? "Empresa creada" : "Nombre actualizado")
            if (created) {
                setScope("BUSINESS")
                setMigrating(true)
            }
        })

    const migrate = () =>
        run(async () => {
            const { moved } = await send("POST", { categoryIds: chosen })
            await queryClient.invalidateQueries()
            setMigrating(false)
            setChosen([])
            toast.success(`${moved} ${moved === 1 ? "movimiento pasó" : "movimientos pasaron"} a tu empresa`)
        })

    return (
        <div className="space-y-5">
            <section className="rounded-[2rem] bg-primary text-primary-foreground p-5 flex items-center gap-3">
                <Link href="/dashboard/settings" aria-label="Volver" className="h-9 w-9 rounded-full bg-white/16 flex items-center justify-center">
                    <ArrowLeft className="h-4.5 w-4.5" />
                </Link>
                <h1 className="flex-1 text-2xl font-black">Empresa</h1>
                <ModuleHelp hero />
            </section>

            <div className="max-w-[640px] mx-auto space-y-4">
                <p className="text-sm text-muted-foreground">Separa las finanzas de tu negocio de las personales.</p>
                {isLoading ? (
                    <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                ) : (
                    <div className="rounded-3xl bg-card border border-border/70 p-6 space-y-4">
                        <div className="flex items-start gap-3">
                            <span className="h-11 w-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                <Building2 className="h-5 w-5" />
                            </span>
                            <div>
                                <h2 className="font-black">{business ? "Tu empresa" : "Crea tu empresa"}</h2>
                                <p className="text-xs text-muted-foreground">
                                    Tendrá sus propias cuentas, movimientos, presupuestos y cifras.
                                </p>
                            </div>
                        </div>
                        <Input
                            aria-label="Nombre de la empresa"
                            value={value}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Nombre de tu negocio"
                            maxLength={80}
                            className="h-11 rounded-xl"
                        />
                        <Button
                            type="button"
                            disabled={saving || value.trim().length < 2 || value.trim() === business?.name}
                            onClick={save}
                            className="w-full rounded-full font-extrabold h-11"
                        >
                            {business ? "Guardar nombre" : "Crear empresa"}
                        </Button>
                        {business && (
                            <button
                                type="button"
                                onClick={() => setMigrating(true)}
                                className="w-full flex items-center justify-center gap-2 rounded-full border border-primary/30 text-primary h-11 text-sm font-extrabold cursor-pointer"
                            >
                                <FolderInput className="h-4 w-4" />
                                Mudar categorías a la empresa
                            </button>
                        )}
                    </div>
                )}
            </div>

            <Dialog open={migrating} onOpenChange={setMigrating}>
                <DialogContent className="sm:max-w-[460px] max-h-[90vh] overflow-y-auto rounded-[2rem]">
                    <DialogTitle className="text-lg font-black">¿Mudar categorías a {business?.name || "tu empresa"}?</DialogTitle>
                    <p className="text-sm text-muted-foreground">
                        Elige hasta {MAX_CATEGORIES}. Todos sus movimientos pasarán a la empresa.
                    </p>
                    <p className="flex gap-2 rounded-2xl bg-amber-500/10 text-amber-800 dark:text-amber-300 p-3 text-xs">
                        <Info className="h-4 w-4 shrink-0" />
                        Se mueve la categoría completa. Para mover solo algunos movimientos, edítalos en Movimientos.
                    </p>
                    <ul className="max-h-[40vh] overflow-y-auto space-y-2">
                        {(expense || []).map((category: any) => {
                            const on = chosen.includes(category.id)
                            return (
                                <li key={category.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 px-3 py-2.5">
                                    <span className="flex items-center gap-2.5 min-w-0">
                                        <CategoryBadge category={category} className="h-8 w-8" />
                                        <span className="text-sm font-bold truncate">{category.name}</span>
                                    </span>
                                    <Switch
                                        aria-label={category.name}
                                        checked={on}
                                        disabled={!on && chosen.length >= MAX_CATEGORIES}
                                        onCheckedChange={(next) =>
                                            setChosen((list) => (next ? [...list, category.id] : list.filter((id) => id !== category.id)))
                                        }
                                    />
                                </li>
                            )
                        })}
                    </ul>
                    <div className="flex gap-2">
                        <Button type="button" variant="outline" onClick={() => setMigrating(false)} className="rounded-full">
                            Ahora no
                        </Button>
                        <Button type="button" disabled={saving || chosen.length === 0} onClick={migrate} className="flex-1 rounded-full font-extrabold">
                            Mudar {chosen.length > 0 ? chosen.length : ""}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
