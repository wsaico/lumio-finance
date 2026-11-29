/**
 * Textos de ayuda "?" de cada módulo. La app nativa tiene una copia idéntica en
 * mobile/src/lib/help-content.ts (una prueba verifica que no se separen).
 */
export interface HelpEntry {
    title: string
    lines: string[]
    videoUrl?: string
}

export const HELP_CONTENT = {
    transactions: {
        title: "Movimientos",
        lines: [
            "Aquí está todo lo que entra y sale de tus cuentas.",
            "Toca un movimiento para ver el detalle o corregirlo.",
            "Para registrar, usa la barra de abajo: dictar, escribir, escanear o chat.",
        ],
    },
    accounts: {
        title: "Cuentas y tarjetas",
        lines: [
            "Cada cuenta o tarjeta tiene su propio saldo y moneda.",
            "En una tarjeta de crédito ves lo que debes y lo que te queda de línea.",
            "Pagar la tarjeta es mover dinero entre tus cuentas: no cuenta como un gasto nuevo.",
        ],
    },
    business: {
        title: "Empresa",
        lines: [
            "Lo de tu negocio se ve aparte: cuentas, movimientos, presupuestos y cifras.",
            "Cambia entre Personal y Empresa con el selector de arriba.",
            "Puedes mudar categorías completas a la empresa.",
        ],
    },
    budgets: {
        title: "Presupuestos",
        lines: [
            "Un presupuesto es el tope que te pones para gastar en un mes.",
            "Puede ser para una categoría o para todos tus gastos.",
            "También puedes pedírselo al chat: \"crea un presupuesto de 500 para comida\".",
        ],
    },
    goals: {
        title: "Metas de ahorro",
        lines: [
            "Una meta es un monto que quieres juntar para una fecha.",
            "Cada aporte que registras acerca la barra a tu objetivo.",
            "Apartar dinero para una meta no cuenta como gasto.",
        ],
    },
    subscriptions: {
        title: "Suscripciones y programados",
        lines: [
            "Pagos que se repiten o que ya sabes que vienen.",
            "No descuentan tu saldo hasta que confirmas el pago.",
            "También puedes pedírselo al chat: \"recuérdame Internet 89 soles el 15, cada mes\".",
        ],
    },
    loans: {
        title: "Préstamos",
        lines: [
            "Registra lo que prestaste y lo que debes.",
            "Prestar o recibir un préstamo no cuenta como gasto ni como ingreso.",
            "Anota cada pago para saber cuánto falta.",
        ],
    },
    planning: {
        title: "Planificación base cero",
        lines: [
            "Es una herramienta avanzada y opcional.",
            "Repartes tu ingreso del mes hasta que no quede dinero sin destino.",
            "Si prefieres algo simple, usa Presupuestos.",
        ],
    },
    analysis: {
        title: "Análisis",
        lines: [
            "Compara lo que entra con lo que sale y en qué se va tu dinero.",
            "Las monedas distintas no se suman sin convertir.",
            "Con pocos datos, las conclusiones son poco fiables.",
        ],
    },
    reports: {
        title: "Reportes",
        lines: ["Resúmenes de un periodo para revisar o exportar."],
    },
    pending: {
        title: "Gastos por aprobar",
        lines: [
            "Movimientos detectados en los correos de tu banco.",
            "Nada se registra hasta que lo apruebas, salvo que actives manos libres.",
            "Si corriges una categoría, puedes crear una regla para la próxima vez.",
        ],
    },
    memory: {
        title: "Memoria",
        lines: [
            "Reglas para clasificar solo, por ejemplo: Starbucks va a Comida.",
            "Se aplican a lo que llega por correo y a lo que dictas en el chat.",
            "Puedes crearlas hablando: \"siempre que gaste en X, ponlo en Y\".",
        ],
    },
    chat: {
        title: "Lumio AI",
        lines: [
            "Cuenta un gasto o pregunta cuánto gastaste.",
            "Puede crear presupuestos, metas, recordatorios, cuentas y reglas.",
            "Siempre te muestra una tarjeta para confirmar antes de guardar.",
        ],
    },
    rates: {
        title: "Tipos de cambio",
        lines: ["Las tasas que se usan para convertir entre monedas."],
    },
    settings: {
        title: "Ajustes",
        lines: ["Tu perfil, seguridad, apariencia, categorías y datos."],
    },
} satisfies Record<string, HelpEntry>

export type HelpModule = keyof typeof HELP_CONTENT
