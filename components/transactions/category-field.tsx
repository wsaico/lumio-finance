"use client"

import { useState } from "react"
import { ChevronRight } from "lucide-react"
import { CategoryIcon } from "@/components/icons/category-icon"
import { PremiumCategoryPicker, type CategoryOption } from "@/components/ui/premium-category-picker"
import { cn } from "@/lib/utils"

/** Círculo de color con el icono de la categoría: igual en toda la app. */
export function CategoryBadge({
    category,
    icon,
    className,
}: {
    category?: { icon?: string | null; color?: string | null } | null
    icon?: string | null
    className?: string
}) {
    return (
        <span
            className={cn("h-9 w-9 rounded-full flex items-center justify-center text-white shrink-0", className)}
            style={{ backgroundColor: category?.color || "var(--primary)" }}
        >
            <CategoryIcon name={icon || category?.icon || "circle-help"} className="h-[55%] w-[55%]" />
        </span>
    )
}

/**
 * El único campo para elegir categoría: botón con icono que abre el selector con
 * buscador, iconos y subcategorías.
 */
export function CategoryField({
    categories,
    value,
    subcategoryId,
    onChange,
    type = "EXPENSE",
    recentCategoryIds,
    placeholder = "Elegir categoría",
    size = "default",
}: {
    categories: CategoryOption[]
    value?: string
    subcategoryId?: string
    onChange: (categoryId: string, subcategoryId?: string) => void
    type?: "EXPENSE" | "INCOME"
    recentCategoryIds?: string[]
    placeholder?: string
    size?: "default" | "compact"
}) {
    const [open, setOpen] = useState(false)
    const category = categories.find((c) => c.id === value)
    const sub = category?.subcategories?.find((s) => s.id === subcategoryId)

    return (
        <>
            <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setOpen(true)}
                className={cn(
                    "w-full flex items-center gap-3 rounded-full border border-border/70 hover:border-primary/40 bg-card pr-4 text-left cursor-pointer",
                    size === "compact" ? "h-11 pl-1.5" : "h-14 pl-2"
                )}
            >
                <CategoryBadge category={category} icon={sub?.icon} className={size === "compact" ? "h-8 w-8" : "h-10 w-10"} />
                <span className={cn("flex-1 min-w-0 truncate font-extrabold", size === "compact" ? "text-xs" : "text-sm")}>
                    {category ? [category.name, sub?.name].filter(Boolean).join(" · ") : placeholder}
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
            <PremiumCategoryPicker
                open={open}
                onOpenChange={setOpen}
                categories={categories}
                selectedCategoryId={value}
                selectedSubcategoryId={subcategoryId}
                recentCategoryIds={recentCategoryIds}
                type={type}
                onSelect={onChange}
            />
        </>
    )
}
