"use client"

import React, { useState } from "react"
import Link from "next/link"
import { ArrowRight, Check, ChevronDown, Lock, Mail, MessageCircle, Mic, ScanLine, ShieldCheck, Briefcase, Globe2 } from "lucide-react"
import type { PlanDefinition } from "@/lib/entitlements"
import type { SystemBrandingSettings } from "@/lib/server/system-settings"
import { resolveBrand } from "@/lib/brand"
import { cn } from "@/lib/utils"
import { Mascot } from "@/components/brand/mascot"
import {
    AccountsMock,
    BudgetMock,
    ChatMock,
    EmailMock,
    GoalsMock,
    HabitTimeline,
    LoansMock,
    MovementsMock,
    NotificationFlow,
    ScanMock,
    VoiceMock,
    mockPanel,
} from "./mocks"

interface LandingPageProps {
    settings: SystemBrandingSettings
    plans: PlanDefinition[]
    isAuthenticated: boolean
}

const CAPTURE = [
    {
        id: "email",
        icon: Mail,
        pose: "approve" as const,
        title: "Desde tu correo, solo",
        text: "Cada aviso de consumo, transferencia o Yape que te manda tu banco se convierte en un movimiento. Tú solo confirmas.",
        mock: EmailMock,
    },
    {
        id: "voice",
        icon: Mic,
        pose: "mic" as const,
        title: "Dilo en voz alta",
        text: "“Gasté 25 soles en taxi”. Kolqi entiende el monto, la categoría y la cuenta. Sirve para lo que pagas en efectivo.",
        mock: VoiceMock,
    },
    {
        id: "scan",
        icon: ScanLine,
        pose: "scan" as const,
        title: "Foto o PDF del comprobante",
        text: "Boletas, facturas y capturas de Yape o Plin. Lee comercio, fecha, total y RUC, y lo guarda con el comprobante.",
        mock: ScanMock,
    },
    {
        id: "chat",
        icon: MessageCircle,
        pose: "chat" as const,
        title: "Pregúntale lo que quieras",
        text: "Cuánto gastaste, en qué se fue, cuánto te queda. Y si le dices cómo ordenar algo, lo recuerda para la próxima.",
        mock: ChatMock,
    },
]

const TOUR = [
    { id: "movements", label: "Movimientos", title: "Todo lo que entra y sale, ordenado por día", mock: MovementsMock },
    { id: "budget", label: "Presupuesto", title: "Cuánto te queda y cuánto puedes gastar al día", mock: BudgetMock },
    { id: "goals", label: "Metas", title: "Ahorra para algo concreto y mira cuánto falta", mock: GoalsMock },
    { id: "loans", label: "Préstamos", title: "Cuotas pagadas, la próxima y lo que debes", mock: LoansMock },
    { id: "accounts", label: "Cuentas y tarjetas", title: "Tus cuentas juntas por banco, y la deuda de cada tarjeta aparte", mock: AccountsMock },
]

const FAQS = [
    {
        q: "¿Kolqi lee todos mis correos?",
        a: "No. Solo busca los correos de los remitentes de tus bancos y billeteras (BCP, Interbank, BBVA, Scotiabank, Yape, Plin y los que tú agregues). El permiso es de solo lectura y puedes quitarlo cuando quieras desde la app.",
    },
    {
        q: "¿Funciona con Gmail y con Outlook?",
        a: "Sí. Puedes conectar Gmail, Outlook o Hotmail. Si no quieres conectar tu correo, igual puedes registrar por voz, con foto del comprobante o escribiendo.",
    },
    {
        q: "¿Qué pasa si Kolqi se equivoca de categoría?",
        a: "Lo corriges con un toque y puedes pedirle que lo recuerde. La próxima vez ese comercio va directo a la categoría que elegiste.",
    },
    {
        q: "¿Mis datos están seguros?",
        a: "Cada cuenta está aislada en la base de datos: nadie más puede ver tus movimientos. Puedes bloquear la app con PIN o huella, y ocultar los montos con un toque.",
    },
    {
        q: "¿Cuánto cuesta?",
        a: "Empiezas con días de prueba con todo incluido. Después puedes seguir gratis con el Plan Básico o pasar a Premium cuando quieras desde tu cuenta, en la sección Plan.",
    },
]

const cycleLabel: Record<PlanDefinition["billing_cycle"], string> = {
    FREE: "",
    MONTHLY: "al mes",
    SEMIANNUAL: "cada 6 meses",
    ANNUAL: "al año",
    LIFETIME: "pago único",
}

export function LandingPage({ settings, plans, isAuthenticated }: LandingPageProps) {
    const [tour, setTour] = useState(TOUR[0].id)
    const [openFaq, setOpenFaq] = useState<number | null>(0)

    const brandColor = resolveBrand(settings.primary_color)
    const appName = settings.app_name || "Kolqi"
    const trialDays = settings.trial_days || 15
    const appHostUrl = process.env.NEXT_PUBLIC_APP_URL || ""
    const registerHref = `${appHostUrl}/register`
    const loginHref = `${appHostUrl}/login`
    const startHref = isAuthenticated ? `${appHostUrl}/dashboard` : registerHref
    const startLabel = isAuthenticated ? "Ir a mi cuenta" : `Prueba ${trialDays} días gratis`

    const paidPlans = plans.filter((p) => p.code !== "FREE" && p.is_active !== false).sort((a, b) => a.sort_order - b.sort_order)
    const freePlan = plans.find((p) => p.code === "FREE")
    const activeTour = TOUR.find((t) => t.id === tour) || TOUR[0]
    const TourMock = activeTour.mock

    const section = "mx-auto max-w-6xl px-5 sm:px-8"
    const eyebrow = "text-xs font-extrabold uppercase tracking-[0.14em] text-[#E2400C] dark:text-[#FF8A5B]"
    const h2 = "text-3xl font-black leading-[1.05] tracking-tight text-foreground sm:text-[2.75rem]"

    return (
        <div className="min-h-screen bg-background text-foreground" style={{ "--brand": brandColor } as React.CSSProperties}>
            {/* NAVEGACIÓN */}
            <header className="sticky top-0 z-50 border-b border-border/60 bg-background/85 backdrop-blur-xl">
                <div className={cn(section, "flex h-16 items-center justify-between gap-6")}>
                    <Link href="/" aria-label={appName} className="shrink-0">
                        <img src="/brand/kolqi-logo.svg" alt={appName} className="h-8 w-auto dark:hidden" />
                        <img src="/brand/kolqi-logo-white.svg" alt={appName} className="hidden h-8 w-auto dark:block" />
                    </Link>
                    <nav className="hidden items-center gap-8 text-sm font-semibold text-muted-foreground md:flex">
                        <a href="#como-funciona" className="hover:text-foreground">Cómo funciona</a>
                        <a href="#funciones" className="hover:text-foreground">Funciones</a>
                        <a href="#precios" className="hover:text-foreground">Precios</a>
                        <a href="#preguntas" className="hover:text-foreground">Preguntas</a>
                    </nav>
                    <div className="flex items-center gap-2">
                        {!isAuthenticated && (
                            <Link href={loginHref} className="hidden px-3 py-2 text-sm font-bold text-foreground hover:text-primary sm:block">
                                Iniciar sesión
                            </Link>
                        )}
                        <Link
                            href={startHref}
                            className="rounded-full bg-primary px-4 py-2.5 text-sm font-extrabold text-primary-foreground hover:opacity-90"
                        >
                            {isAuthenticated ? "Mi cuenta" : "Empieza gratis"}
                        </Link>
                    </div>
                </div>
            </header>

            {/* PORTADA */}
            <section className={cn(section, "grid items-center gap-12 pb-16 pt-12 sm:pt-20 lg:grid-cols-[1.05fr_1fr] lg:pb-24")}>
                <div className="space-y-7">
                    <h1 className="text-[2.9rem] font-black leading-[0.98] tracking-tight text-foreground sm:text-6xl lg:text-[4.4rem]">
                        Tus gastos se anotan <span className="text-primary">solos</span>.
                        <br />
                        Tú solo <span className="relative whitespace-nowrap">confirmas<span className="absolute inset-x-0 -bottom-1 h-2 rounded-full bg-[#FF5A1F]/80" /></span>.
                    </h1>
                    <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
                        La mayoría deja de anotar sus gastos a los pocos días. Kolqi lee los avisos que te manda tu banco, registra cada
                        consumo y lo ordena por ti. Para lo que pagas en efectivo, se lo dices o le mandas la foto.
                    </p>
                    <div className="flex flex-col gap-3 sm:flex-row">
                        <Link
                            href={startHref}
                            className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-7 py-4 text-base font-extrabold text-primary-foreground hover:opacity-90"
                        >
                            {startLabel} <ArrowRight className="h-4 w-4" />
                        </Link>
                        <a
                            href="#como-funciona"
                            className="inline-flex items-center justify-center rounded-full border border-border px-7 py-4 text-base font-bold text-foreground hover:bg-muted"
                        >
                            Ver cómo funciona
                        </a>
                    </div>
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Lock className="h-4 w-4 text-primary" />
                        Solo lee avisos de tus bancos. Nunca tus correos personales.
                    </p>
                </div>

                <div className="relative mx-auto w-full max-w-[520px]">
                    {/* La mascota arriba a la derecha; el aviso y el gasto anotado debajo, sin taparle la cara */}
                    <div className="absolute right-0 top-0 hidden h-[340px] w-[300px] overflow-hidden rounded-[2.25rem] bg-[#E4E5E9] sm:block">
                        <img src="/brand/mascot/kolqi-3d.webp" alt="Kolqi, la mascota" className="h-full w-full object-cover object-[50%_40%]" />
                    </div>
                    <div className="relative pt-2 sm:w-[76%] sm:pt-[250px]">
                        <NotificationFlow />
                    </div>
                </div>
            </section>

            {/* EL PROBLEMA */}
            <section className="border-y border-border/60 bg-card/60">
                <div className={cn(section, "grid items-center gap-12 py-20 lg:grid-cols-2")}>
                    <div className="space-y-5">
                        <p className={eyebrow}>Por qué las apps de gastos se abandonan</p>
                        <h2 className={h2}>El problema no eres tú. Es tener que anotar todo.</h2>
                        <p className="text-lg leading-relaxed text-muted-foreground">
                            Empiezas con ganas. Al tercer día se te pasa un gasto, luego otro, y los números dejan de cuadrar. Kolqi cambia el
                            orden: la app anota y tú revisas. Así tus cuentas siguen al día aunque tengas una semana ocupada.
                        </p>
                    </div>
                    <HabitTimeline />
                </div>
            </section>

            {/* CÓMO FUNCIONA */}
            <section id="como-funciona" className={cn(section, "scroll-mt-20 py-20 sm:py-28")}>
                <div className="max-w-2xl space-y-4">
                    <p className={eyebrow}>Cómo funciona</p>
                    <h2 className={h2}>Conecta tu correo una vez. Lo demás pasa solo.</h2>
                </div>
                <ol className="mt-12 grid gap-5 md:grid-cols-3">
                    {[
                        { n: "1", t: "Conecta tu correo", d: "Gmail, Outlook o Hotmail, con permiso de solo lectura. Eliges tus bancos." },
                        { n: "2", t: "Kolqi lee tus avisos", d: "Cada consumo, transferencia o Yape se convierte en un movimiento con su categoría." },
                        { n: "3", t: "Tú confirmas", d: "Revisas en segundos. Lo que corriges, Kolqi lo aprende para la próxima." },
                    ].map((s) => (
                        <li key={s.n} className={cn(mockPanel, "space-y-3 p-7")}>
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-base font-black text-primary-foreground">
                                {s.n}
                            </span>
                            <h3 className="text-xl font-black text-foreground">{s.t}</h3>
                            <p className="leading-relaxed text-muted-foreground">{s.d}</p>
                        </li>
                    ))}
                </ol>
            </section>

            {/* FORMAS DE REGISTRAR */}
            <section id="funciones" className="scroll-mt-20 bg-[#F2F5FB] py-20 dark:bg-[#0D1528] sm:py-28">
                <div className={section}>
                    <div className="max-w-2xl space-y-4">
                        <p className={eyebrow}>Cuatro formas de registrar</p>
                        <h2 className={h2}>Sin formularios. Como te salga más fácil.</h2>
                    </div>
                    <div className="mt-12 grid gap-5 md:grid-cols-2">
                        {CAPTURE.map((c) => {
                            const Mock = c.mock
                            return (
                                <article key={c.id} className={cn(mockPanel, "grid gap-6 p-7 sm:grid-cols-[1fr_120px]")}>
                                    <div className="space-y-3">
                                        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-tint-blue text-primary">
                                            <c.icon className="h-5 w-5" />
                                        </span>
                                        <h3 className="text-xl font-black text-foreground">{c.title}</h3>
                                        <p className="leading-relaxed text-muted-foreground">{c.text}</p>
                                    </div>
                                    <Mascot pose={c.pose} className="hidden h-[132px] w-[120px] self-start sm:block" label={`Kolqi: ${c.title}`} />
                                    <div className="rounded-2xl border border-border/70 bg-background/60 p-4 sm:col-span-2">
                                        <Mock />
                                    </div>
                                </article>
                            )
                        })}
                    </div>
                </div>
            </section>

            {/* RECORRIDO DEL PRODUCTO */}
            <section className={cn(section, "py-20 sm:py-28")}>
                <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
                    <div className="space-y-6">
                        <p className={eyebrow}>Todo tu dinero, claro</p>
                        <h2 className={h2}>Ves en qué se va tu plata sin abrir un Excel.</h2>
                        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Partes de Kolqi">
                            {TOUR.map((t) => (
                                <button
                                    key={t.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={tour === t.id}
                                    onClick={() => setTour(t.id)}
                                    className={cn(
                                        "cursor-pointer rounded-full px-4 py-2 text-sm font-bold transition-colors",
                                        tour === t.id ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>
                        <p className="text-xl font-extrabold leading-snug text-foreground">{activeTour.title}</p>
                    </div>
                    <div className="relative">
                        <div className={cn(mockPanel, "mx-auto max-w-[440px] p-6")} role="tabpanel">
                            <TourMock />
                            <p className="mt-5 text-[11px] font-semibold text-muted-foreground">Datos de ejemplo</p>
                        </div>
                    </div>
                </div>
            </section>

            {/* PERSONAL, EMPRESA Y MONEDAS */}
            <section className="border-y border-border/60 bg-card/60">
                <div className={cn(section, "grid gap-5 py-16 md:grid-cols-3")}>
                    {[
                        { icon: Briefcase, t: "Personal y negocio, separados", d: "Lleva tus gastos y los de tu emprendimiento en el mismo lugar, sin mezclarlos." },
                        { icon: Globe2, t: "Soles, dólares y más", d: "Cada cuenta en su moneda, con el tipo de cambio del día y la opción de fijar el tuyo." },
                        { icon: ShieldCheck, t: "Privado de verdad", d: "Tu información no se comparte. Bloqueo con PIN o huella y montos ocultos con un toque." },
                    ].map((f) => (
                        <div key={f.t} className="flex gap-4">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-tint-blue text-primary">
                                <f.icon className="h-5 w-5" />
                            </span>
                            <div>
                                <h3 className="font-black text-foreground">{f.t}</h3>
                                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{f.d}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* PRECIOS */}
            <section id="precios" className={cn(section, "scroll-mt-20 py-20 sm:py-28")}>
                <div className="mx-auto max-w-2xl space-y-4 text-center">
                    <p className={eyebrow}>Precios</p>
                    <h2 className={h2}>Pruébalo {trialDays} días con todo incluido.</h2>
                    <p className="text-lg text-muted-foreground">Sin tarjeta para empezar. Si no te sirve, sigues gratis con el Plan Básico.</p>
                </div>
                <div className={cn("mx-auto mt-12 grid max-w-5xl gap-5", paidPlans.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2")}>
                    {paidPlans.slice(0, 3).map((plan) => {
                        const featured = plan.billing_cycle === "ANNUAL"
                        return (
                            <div
                                key={plan.code}
                                className={cn(
                                    mockPanel,
                                    "flex flex-col gap-6 p-7",
                                    featured && "border-primary ring-1 ring-primary"
                                )}
                            >
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <h3 className="text-lg font-black text-foreground">{plan.name}</h3>
                                        {plan.badge && (
                                            <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-extrabold", featured ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                                                {plan.badge}
                                            </span>
                                        )}
                                    </div>
                                    <p className="flex items-baseline gap-1.5">
                                        <span className="text-4xl font-black tabular-nums text-foreground">S/. {plan.price_pen}</span>
                                        <span className="text-sm font-semibold text-muted-foreground">{cycleLabel[plan.billing_cycle]}</span>
                                    </p>
                                    <p className="text-sm leading-relaxed text-muted-foreground">{plan.description}</p>
                                </div>
                                <ul className="flex-1 space-y-2.5 border-t border-border/60 pt-5">
                                    {(plan.features || []).slice(0, 6).map((f) => (
                                        <li key={f} className="flex gap-2.5 text-sm text-foreground">
                                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {f}
                                        </li>
                                    ))}
                                </ul>
                                <Link
                                    href={startHref}
                                    className={cn(
                                        "rounded-full py-3 text-center text-sm font-extrabold",
                                        featured ? "bg-primary text-primary-foreground hover:opacity-90" : "border border-border text-foreground hover:bg-muted"
                                    )}
                                >
                                    {startLabel}
                                </Link>
                            </div>
                        )
                    })}
                </div>
                {freePlan && (
                    <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-muted-foreground">
                        <span className="font-bold text-foreground">{freePlan.name}, gratis:</span> {freePlan.description}
                    </p>
                )}
            </section>

            {/* PREGUNTAS */}
            <section id="preguntas" className="scroll-mt-20 border-t border-border/60 bg-card/60 py-20 sm:py-28">
                <div className="mx-auto max-w-3xl px-5 sm:px-8">
                    <h2 className={cn(h2, "text-center")}>Preguntas frecuentes</h2>
                    <div className="mt-10 divide-y divide-border/70 border-y border-border/70">
                        {FAQS.map((item, i) => {
                            const open = openFaq === i
                            return (
                                <div key={item.q}>
                                    <button
                                        type="button"
                                        aria-expanded={open}
                                        onClick={() => setOpenFaq(open ? null : i)}
                                        className="flex w-full cursor-pointer items-center justify-between gap-4 py-5 text-left text-base font-extrabold text-foreground"
                                    >
                                        {item.q}
                                        <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
                                    </button>
                                    {open && <p className="pb-5 leading-relaxed text-muted-foreground">{item.a}</p>}
                                </div>
                            )
                        })}
                    </div>
                </div>
            </section>

            {/* CIERRE */}
            <section className={cn(section, "py-20 sm:py-24")}>
                <div className="grid items-center gap-8 overflow-hidden rounded-[2.5rem] bg-[#0032A8] px-8 py-12 text-white sm:px-14 md:grid-cols-[1fr_220px]">
                    <div className="space-y-5">
                        <h2 className="text-3xl font-black leading-[1.05] tracking-tight sm:text-5xl">Deja que Kolqi anote. Tú decides.</h2>
                        <p className="max-w-lg text-lg text-white/80">Conecta tu correo en un minuto y mira tus gastos del mes ordenados hoy mismo.</p>
                        <Link
                            href={startHref}
                            className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-4 text-base font-extrabold text-[#0032A8] hover:bg-white/90"
                        >
                            {startLabel} <ArrowRight className="h-4 w-4" />
                        </Link>
                    </div>
                    {/* Círculo claro detrás: la cabeza azul no se pierde sobre el azul */}
                    <div className="relative mx-auto hidden h-[240px] w-[240px] items-center justify-center md:flex">
                        <span className="absolute inset-2 rounded-full bg-white/90" />
                        <Mascot pose="wave" float className="relative h-[220px] w-[200px]" label="Kolqi saludando" />
                    </div>
                </div>
            </section>

            {/* PIE */}
            <footer className="border-t border-border/60">
                <div className={cn(section, "flex flex-col items-center justify-between gap-5 py-10 text-sm text-muted-foreground md:flex-row")}>
                    <div className="flex items-center gap-4">
                        <img src="/brand/kolqi-logo.svg" alt={appName} className="h-6 w-auto dark:hidden" />
                        <img src="/brand/kolqi-logo-white.svg" alt={appName} className="hidden h-6 w-auto dark:block" />
                        <span>© {new Date().getFullYear()} {appName}</span>
                    </div>
                    <nav className="flex items-center gap-6 font-semibold">
                        <Link href="/privacidad" className="hover:text-foreground">Privacidad</Link>
                        <Link href="/terminos" className="hover:text-foreground">Términos</Link>
                        <Link href={loginHref} className="hover:text-foreground">Iniciar sesión</Link>
                    </nav>
                </div>
            </footer>
        </div>
    )
}
