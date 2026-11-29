// Un solo catálogo de ajustes para la web y la app (copia idéntica en mobile/src/lib).
// Nombres, descripciones y opciones salen de aquí: así no se desalinean.

export type Option<T extends string = string> = { value: T; label: string }
type Setting<T extends string = string> = { title: string; description: string; options?: Option<T>[] }

export const SETTINGS = {
    theme: {
        title: "Tema",
        description: "Claro, oscuro o según tu equipo",
        options: [
            { value: "system", label: "Sistema" },
            { value: "light", label: "Claro" },
            { value: "dark", label: "Oscuro" },
        ],
    },
    accent: { title: "Color principal", description: "El color de botones y resaltados" },
    materialYou: { title: "Material You", description: "Tiñe fondos y tarjetas con tu color principal" },
    highContrast: { title: "Alto contraste", description: "Textos y bordes más nítidos" },
    iconStyle: {
        title: "Forma de los íconos",
        description: "Cómo se ven los íconos de categorías y ajustes",
        options: [
            { value: "rounded", label: "Redondeado" },
            { value: "soft", label: "Suave" },
            { value: "circle", label: "Circular" },
        ],
    },
    progressBarStyle: {
        title: "Barras de progreso",
        description: "Cómo se dibuja el avance de presupuestos y metas",
        options: [
            { value: "gradient", label: "Degradado" },
            { value: "simple", label: "Simple" },
            { value: "segmented", label: "Segmentada" },
        ],
    },
    motionMode: {
        title: "Animaciones",
        description: "Redúcelas si te marean o para ahorrar batería",
        options: [
            { value: "full", label: "Completas" },
            { value: "reduced", label: "Reducidas" },
            { value: "none", label: "Sin animaciones" },
        ],
    },
    fontFamily: { title: "Fuente", description: "La tipografía de toda la app" },
    fontScale: { title: "Tamaño del texto", description: "Agranda o achica todos los textos" },
    leftHandedMode: {
        title: "Modo zurdo",
        description: "Invierte el orden de la barra inferior para usarla con la mano izquierda",
    },
    txListDensity: {
        title: "Densidad de la lista",
        description: "Cuántos movimientos ves por pantalla",
        options: [
            { value: "comfortable", label: "Cómoda" },
            { value: "compact", label: "Compacta" },
        ],
    },
    txAmountTotalStyle: {
        title: "Totales del día",
        description: "Color del total de ingresos y gastos de cada día",
        options: [
            { value: "colorful", label: "Con color" },
            { value: "neutral", label: "Neutro" },
        ],
    },
    autoSuggestTitles: {
        title: "Sugerir títulos y categorías",
        description: "Completa la descripción y la categoría según tu historial",
    },
    showAttachmentsButton: {
        title: "Botón de adjuntos",
        description: "Para agregar la foto o el PDF del comprobante",
    },
    enableAIReceiptScanning: {
        title: "Escáner de comprobantes con IA",
        description: "Lee comercio, fecha y monto de boletas y facturas",
    },
    defaultAutoPayRecurring: {
        title: "Pago automático por defecto",
        description: "Las nuevas suscripciones se registran solas al vencer",
    },
    manualPayDateMode: {
        title: "Fecha al marcar como pagado",
        description: "Qué fecha se guarda cuando confirmas un pago programado",
        options: [
            { value: "scheduled", label: "La programada" },
            { value: "today", label: "La de hoy" },
        ],
    },
    confirmAmountMode: {
        title: "Confirmar el monto al pagar",
        description: "Cuándo preguntarte el monto de un pago programado",
        options: [
            { value: "if_zero", label: "Si no tiene monto" },
            { value: "always", label: "Siempre" },
            { value: "never", label: "Nunca" },
        ],
    },
    budgetTotalType: {
        title: "Cifra de los presupuestos",
        description: "El porcentaje se muestra siempre al lado",
        options: [
            { value: "remaining", label: "Lo que queda" },
            { value: "spent", label: "Lo gastado" },
        ],
    },
    goalTotalType: {
        title: "Cifra de las metas",
        description: "Qué monto destacar en cada meta",
        options: [
            { value: "remaining", label: "Lo que falta" },
            { value: "saved", label: "Lo ahorrado" },
        ],
    },
    homeWidgets: { title: "Bloques de Inicio", description: "Elige qué bloques ves en Inicio" },
} satisfies Record<string, Setting>

/** Las secciones de Ajustes: el mismo nombre en el menú, en el título de cada pantalla, en web y app */
export const SECTIONS = {
    general: { title: "General y seguridad", description: "Perfil, bloqueo con PIN, saldos ocultos y página de inicio" },
    appearance: { title: "Tema y estilo", description: "Colores, íconos, fuente y animaciones" },
    transactions: { title: "Transacciones", description: "Registro, pagos programados y cifras de presupuestos" },
    localization: { title: "Regional y moneda", description: "País, moneda principal, zona horaria y formato numérico" },
    data: { title: "Datos y copias", description: "Exportar a Excel o CSV, copias de seguridad y Google Drive" },
    about: { title: "Acerca de Kolqi", description: "Versión, guía de inicio y ayuda" },
} as const

/** Los bloques de Inicio, en el orden en que aparecen */
export const HOME_BLOCKS = [
    { key: "charts", title: "Ingresos vs gastos", description: "Lo que entró y salió en los últimos meses" },
    { key: "kpis", title: "Colchón financiero", description: "Cuántos meses te cubre tu ahorro" },
    { key: "recentTx", title: "Necesita tu atención", description: "Gastos por aprobar y el próximo pago" },
    { key: "budgets", title: "En qué se fue", description: "Tus gastos del mes por categoría" },
] as const

/** Grupos de cada pantalla de Ajustes: mismos títulos en web y app */
export const GROUPS = {
    look: "Tema",
    style: "Estilo",
    text: "Texto y movimiento",
    list: "Lista de movimientos",
    adding: "Al registrar",
    scheduled: "Pagos programados",
    figures: "Presupuestos y metas",
} as const

export const optionLabel = (setting: { options?: Option[] }, value: string) =>
    setting.options?.find((o) => o.value === value)?.label ?? value

/** Valores antiguos ("percentage") pasan a la opción por defecto */
export const budgetFigure = (value: string): "remaining" | "spent" => (value === "spent" ? "spent" : "remaining")
export const goalFigure = (value: string): "remaining" | "saved" => (value === "saved" ? "saved" : "remaining")

/** Texto de un presupuesto según la cifra elegida */
export function budgetText(mode: string, spent: number, limit: number, money: (n: number) => string): string {
    if (budgetFigure(mode) === "spent") return `${money(spent)} de ${money(limit)}`
    if (spent > limit) return `Te pasaste por ${money(spent - limit)}`
    return `Quedan ${money(limit - spent)} de ${money(limit)}`
}

/** Texto de una meta según la cifra elegida */
export function goalText(mode: string, saved: number, target: number, money: (n: number) => string): string {
    if (goalFigure(mode) === "remaining" && saved < target) return `Faltan ${money(target - saved)} de ${money(target)}`
    return `${money(saved)} de ${money(target)}`
}
