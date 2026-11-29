/**
 * Identidad de marca, en un solo lugar. La app nativa tiene una copia idéntica
 * en mobile/src/lib/brand.ts y app/globals.css usa los mismos valores (las
 * pruebas lo verifican).
 *
 * Azul y naranja dominan. El azul da estructura y botones principales; el
 * naranja de interfaz marca las acciones de registrar o añadir; las pestañas
 * activas llevan el degradado de ambos.
 */
export const BRAND_BLUE = "#0032A8"
export const BRAND_ORANGE = "#FF5000"
/** Naranja para interfaces: botones y acciones (más contraste con texto blanco). */
export const BRAND_ORANGE_UI = "#ED3900"

/** Secundarios: solo fondos suaves de secciones, avisos e insignias. */
export const BRAND_TINTS = {
    blue: "#D9EBFF",
    peach: "#FFEDE5",
    aqua: "#E6FFFF",
    sand: "#F0EBE1",
    cream: "#FFF9DE",
} as const

/** Colores que antes venían por defecto y pudieron quedar guardados. */
const LEGACY_DEFAULTS = ["#7c3aed", "#5b35d5", "#7c5cfc", "#002a8d"]

export function resolveBrand(color?: string | null): string {
    if (!color || LEGACY_DEFAULTS.includes(color.toLowerCase())) return BRAND_BLUE
    return color
}

export const ACCENT_COLORS = [
    { name: "Azul Lumio", value: BRAND_BLUE },
    { name: "Violeta", value: "#6D3AE0" },
    { name: "Índigo", value: "#6366F1" },
    { name: "Azul cielo", value: "#0EA5E9" },
    { name: "Esmeralda", value: "#10B981" },
    { name: "Rosa", value: "#F43F5E" },
]
