"use client"

import React, { useState, useMemo } from "react"
import Link from "next/link"
import {
    Search,
    Plus,
    MoreVertical,
    HelpCircle,
    Pencil,
    Trash2,
    Loader2,
} from "lucide-react"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { NotificationsPopover } from "@/components/layout/notifications-popover"
import { CategoryFormModal } from "@/components/categories/category-form-modal"
import { CategoryIcon } from "@/components/icons/category-icon"
import { useCategories } from "@/hooks/useCategories"
import { toast } from "sonner"

export default function CleverCategoriesPage() {
    const { expense, income, disabledIds: serverDisabledIds, isLoading, deleteCategory, refetch } =
        useCategories()
    const [searchQuery, setSearchQuery] = useState("")
    const [disabledIds, setDisabledIds] = useState<Set<string>>(new Set())
    const [createModalOpen, setCreateModalOpen] = useState(false)
    const [editingCategory, setEditingCategory] = useState<any | null>(null)

    React.useEffect(() => {
        setDisabledIds(new Set(serverDisabledIds || []))
    }, [serverDisabledIds])

    const allCategories = useMemo(() => {
        const exp = (expense || []).map((c: any) => ({ ...c, kind: "EXPENSE" }))
        const inc = (income || []).map((c: any) => ({ ...c, kind: "INCOME" }))
        return [...exp, ...inc]
    }, [expense, income])

    const { customCategories, systemCategories } = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        const filtered = allCategories.filter((c) =>
            !q ? true : String(c.name || "").toLowerCase().includes(q)
        )
        return {
            customCategories: filtered.filter((c) => !c.isSystem && c.user_id),
            systemCategories: filtered.filter((c) => c.isSystem || !c.user_id),
        }
    }, [allCategories, searchQuery])

    const toggleCategoryEnabled = async (id: string, name: string) => {
        const nextActive = disabledIds.has(id)
        setDisabledIds((prev) => {
            const next = new Set(prev)
            if (nextActive) next.delete(id)
            else next.add(id)
            return next
        })
        try {
            const res = await fetch(`/api/categories?id=${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ isActive: nextActive }),
            })
            if (!res.ok) throw new Error()
            await refetch()
            if (nextActive) {
                toast.success(`Categoría "${name}" activada`)
            } else {
                toast.info(`Categoría "${name}" desactivada para futuras lecturas de correo`)
            }
        } catch {
            toast.error("No se pudo guardar el estado de la categoría")
            await refetch()
        }
    }

    if (isLoading) {
        return (
            <div className="flex h-80 items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        )
    }

    return (
        <div className="space-y-5 animate-in fade-in duration-300">
            {/* 1. CLEVER HERO BANNER FOR CATEGORÍAS (Clever Screenshot 13) */}
            <section className="rounded-[2rem] bg-primary text-primary-foreground p-6 sm:p-7 shadow-lg shadow-primary/15 flex items-center justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                        Categorías
                    </h1>
                    <p className="text-xs sm:text-sm text-white/85 font-medium">
                        Crea las tuyas y decide cuáles usar en tu perfil personal, en el de empresa o en los dos.
                    </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <Link
                        href="/dashboard/kolqi-ai"
                        className="h-9 w-9 rounded-full bg-white text-foreground flex items-center justify-center shadow-xs"
                    >
                        <HelpCircle className="h-4 w-4" />
                    </Link>
                    <div className="bg-white text-foreground rounded-full h-9 w-9 flex items-center justify-center shadow-xs">
                        <NotificationsPopover />
                    </div>
                </div>
            </section>

            {/* 2. SEARCH BAR + ACTION BUTTONS (+ Categoría | + Subcategoría) */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative flex-1">
                    <Search className="h-4 w-4 text-muted-foreground absolute left-4 top-1/2 -translate-y-1/2" />
                    <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar categorías"
                        className="h-11 pl-10 rounded-full bg-card border-border/70 text-xs sm:text-sm"
                    />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <Button
                        type="button"
                        onClick={() => setCreateModalOpen(true)}
                        className="h-11 px-5 rounded-full font-extrabold text-xs bg-primary text-primary-foreground shadow-sm cursor-pointer"
                    >
                        <Plus className="h-4 w-4 mr-1.5" />
                        Categoría
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setCreateModalOpen(true)}
                        className="h-11 px-5 rounded-full font-extrabold text-xs bg-card border-primary/40 text-primary hover:bg-primary/5 cursor-pointer"
                    >
                        <Plus className="h-4 w-4 mr-1.5" />
                        Subcategoría
                    </Button>
                </div>
            </div>

            {/* 3. TWO-COLUMN LAYOUT: MIS CATEGORÍAS | CATEGORÍAS DEL SISTEMA (Clever Screenshot 13) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Column: MIS CATEGORÍAS */}
                <div className="lg:col-span-4 space-y-3">
                    <div>
                        <p className="text-xs font-black uppercase tracking-wider text-foreground">
                            MIS CATEGORÍAS{" "}
                            <span className="text-primary ml-1">{customCategories.length}</span>
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                            Las que creaste tú. Kolqi también puede crearlas desde el chat.
                        </p>
                    </div>

                    {customCategories.length === 0 ? (
                        <div className="rounded-3xl border border-dashed border-border bg-card/50 p-10 text-center text-xs text-muted-foreground">
                            Aún no tienes categorías propias
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            {customCategories.map((cat) => {
                                const enabled = !disabledIds.has(cat.id)
                                return (
                                    <div
                                        key={cat.id}
                                        className="rounded-2xl bg-card border border-border/70 p-3.5 flex items-center justify-between gap-3 shadow-2xs"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div
                                                className="h-10 w-10 rounded-full flex items-center justify-center shrink-0"
                                                style={{
                                                    backgroundColor: `${cat.color || "#0032A8"}18`,
                                                    color: cat.color || "#0032A8",
                                                }}
                                            >
                                                <CategoryIcon
                                                    name={cat.icon || "tag"}
                                                    className="h-5 w-5"
                                                />
                                            </div>
                                            <span className="font-extrabold text-xs sm:text-sm text-foreground truncate">
                                                {cat.name}
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <Switch
                                                checked={enabled}
                                                onCheckedChange={() =>
                                                    toggleCategoryEnabled(cat.id, cat.name)
                                                }
                                            />
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <button
                                                        type="button"
                                                        className="h-8 w-8 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground cursor-pointer"
                                                    >
                                                        <MoreVertical className="h-4 w-4" />
                                                    </button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent
                                                    align="end"
                                                    className="rounded-2xl p-1.5"
                                                >
                                                    <DropdownMenuItem
                                                        onClick={() => setEditingCategory(cat)}
                                                        className="rounded-xl text-xs font-bold gap-2 cursor-pointer"
                                                    >
                                                        <Pencil className="h-3.5 w-3.5" />
                                                        Editar
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem
                                                        onClick={() =>
                                                            deleteCategory.mutateAsync(cat.id)
                                                        }
                                                        className="rounded-xl text-xs font-bold text-rose-600 gap-2 cursor-pointer"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                        Eliminar
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>

                {/* Right Column: CATEGORÍAS DEL SISTEMA */}
                <div className="lg:col-span-8 space-y-3">
                    <div>
                        <p className="text-xs font-black uppercase tracking-wider text-foreground">
                            CATEGORÍAS DEL SISTEMA{" "}
                            <span className="text-primary ml-1">{systemCategories.length}</span>
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                            Las que apagues dejan de usarse al importar tu Excel y al revisar tus correos.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {systemCategories.map((cat) => {
                            const enabled = !disabledIds.has(cat.id)
                            return (
                                <div
                                    key={cat.id}
                                    className="rounded-2xl bg-card border border-border/70 p-3.5 flex items-center justify-between gap-3 shadow-2xs"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div
                                            className="h-10 w-10 rounded-full flex items-center justify-center shrink-0"
                                            style={{
                                                backgroundColor: `${cat.color || "#0032A8"}18`,
                                                color: cat.color || "#0032A8",
                                            }}
                                        >
                                            <CategoryIcon
                                                name={cat.icon || "tag"}
                                                className="h-5 w-5"
                                            />
                                        </div>
                                        <span className="font-extrabold text-xs sm:text-sm text-foreground truncate">
                                            {cat.name}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <Switch
                                            checked={enabled}
                                            onCheckedChange={() =>
                                                toggleCategoryEnabled(cat.id, cat.name)
                                            }
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setEditingCategory(cat)}
                                            className="h-8 w-8 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground cursor-pointer"
                                            title="Opciones"
                                        >
                                            <MoreVertical className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>
            </div>

            <CategoryFormModal
                open={createModalOpen}
                onOpenChange={setCreateModalOpen}
                defaultType="EXPENSE"
                trigger={null}
            />

            <CategoryFormModal
                open={Boolean(editingCategory)}
                onOpenChange={(o) => !o && setEditingCategory(null)}
                data={editingCategory}
                trigger={null}
            />
        </div>
    )
}
