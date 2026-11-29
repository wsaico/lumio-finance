/** Opciones de apariencia disponibles en Ajustes (única fuente de verdad). */

export { ACCENT_COLORS } from "@/lib/brand"

export const FONT_STACKS: Record<string, string> = {
    Outfit: "'Outfit', system-ui, sans-serif",
    Inter: "'Inter', system-ui, sans-serif",
    "Plus Jakarta Sans": "'Plus Jakarta Sans', system-ui, sans-serif",
    Montserrat: "'Montserrat', system-ui, sans-serif",
}

export const FONT_OPTIONS = [
    { name: "Outfit", description: "Suave, moderno y redondeado" },
    { name: "Inter", description: "Clara y muy legible" },
    { name: "Plus Jakarta Sans", description: "Elegante y amigable" },
    { name: "Montserrat", description: "Firme y geométrica" },
]
