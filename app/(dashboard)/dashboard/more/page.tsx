import Link from "next/link"
import {
    Activity,
    ArrowLeftRight,
    Brain,
    Building2,
    FileSpreadsheet,
    HandCoins,
    Inbox,
    Layers,
    PieChart,
    PiggyBank,
    Repeat,
    Settings,
    Tags,
    Crown,
} from "lucide-react"

/** Menú "Más": los mismos grupos que en la app. */
const SECTIONS = [
    {
        title: "Planificar",
        items: [
            ["Presupuestos", "Topes del mes", "/dashboard/budgets", PieChart],
            ["Metas de ahorro", "Fondos y objetivos", "/dashboard/savings-goals", PiggyBank],
            ["Suscripciones", "Pagos que vienen", "/dashboard/subscriptions", Repeat],
            ["Préstamos", "Por cobrar y pagar", "/dashboard/loans", HandCoins],
            ["Planificación ZBB", "Avanzado: base cero", "/dashboard/planning", Layers],
        ],
    },
    {
        title: "Analizar",
        items: [
            ["Análisis", "Salud y 50/30/20", "/dashboard/analysis", Activity],
            ["Reportes", "Excel, PDF y CSV", "/dashboard/reports", FileSpreadsheet],
            ["Divisas", "Tipos de cambio", "/dashboard/settings/exchange-rates", ArrowLeftRight],
        ],
    },
    {
        title: "Automatizar",
        items: [
            ["Por aprobar", "Gastos del correo", "/dashboard/pending", Inbox],
            ["Memoria", "Reglas y manos libres", "/dashboard/memory", Brain],
        ],
    },
    {
        title: "Configurar",
        items: [
            ["Empresa", "Finanzas del negocio", "/dashboard/business", Building2],
            ["Categorías", "Organiza tus rubros", "/dashboard/settings/categories", Tags],
            ["Planes y pagos", "Premium", "/dashboard/billing", Crown],
            ["Ajustes", "Tema, PIN, respaldo", "/dashboard/settings", Settings],
        ],
    },
] as const

export default function MorePage() {
    return (
        <div className="space-y-5">
            <h1 className="text-2xl font-black">Más</h1>
            {SECTIONS.map((section) => (
                <section key={section.title} className="space-y-2">
                    <h2 className="text-sm font-black text-muted-foreground">{section.title}</h2>
                    <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        {section.items.map(([title, subtitle, href, Icon]) => (
                            <li key={href}>
                                <Link href={href} className="block h-full rounded-3xl bg-card border border-border/70 p-4 hover:border-primary/40">
                                    <span className="h-10 w-10 rounded-2xl bg-tint-blue text-primary flex items-center justify-center mb-2">
                                        <Icon className="h-5 w-5" />
                                    </span>
                                    <span className="block text-sm font-black">{title}</span>
                                    <span className="block text-xs text-muted-foreground">{subtitle}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    )
}
