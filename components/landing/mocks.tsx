import {
    ArrowDown,
    Bus,
    Check,
    Coffee,
    Mail,
    Mic,
    Pencil,
    ShoppingBag,
    Utensils,
    Home,
    Plane,
    ShieldCheck,
    X,
} from "lucide-react"
import { cn } from "@/lib/utils"

/** Maquetas del producto para la portada. Los datos son de ejemplo y lo dicen. */

const panel = "rounded-3xl border border-border bg-card shadow-[0_1px_2px_rgba(10,16,32,0.04),0_12px_32px_-12px_rgba(10,16,32,0.12)]"

function CategoryDot({ icon: Icon, tone }: { icon: typeof Coffee; tone: string }) {
    return (
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl", tone)}>
            <Icon className="h-[18px] w-[18px]" />
        </span>
    )
}

const TONES = {
    food: "bg-[#FFEDE5] text-[#C2410C] dark:bg-[#2B1A12] dark:text-[#FF9A6B]",
    transport: "bg-[#D9EBFF] text-[#0032A8] dark:bg-[#13254D] dark:text-[#8FB0FF]",
    shop: "bg-[#E6FFFF] text-[#0E7490] dark:bg-[#0F2A2F] dark:text-[#67E8F9]",
    home: "bg-[#F0EBE1] text-[#7C5E2A] dark:bg-[#231F18] dark:text-[#E3C48A]",
    travel: "bg-[#FFF9DE] text-[#8A6D00] dark:bg-[#27230F] dark:text-[#F5D565]",
}

/** Del aviso del banco al gasto anotado, esperando un toque */
export function NotificationFlow() {
    return (
        <div className="relative mx-auto w-full max-w-[400px] space-y-3">
            <div className={cn(panel, "p-4")}>
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <Mail className="h-3.5 w-3.5" /> Tu correo · 9:41
                </div>
                <p className="mt-2 text-sm font-extrabold text-foreground">BCP · Consumo con tarjeta</p>
                <p className="text-sm text-muted-foreground">
                    Realizaste un consumo de <span className="font-bold text-foreground">S/. 24.50</span> en STARBUCKS con tu
                    tarjeta ••1543.
                </p>
            </div>

            <div className="flex items-center justify-center gap-2 text-[11px] font-bold text-muted-foreground">
                <span className="h-px w-10 bg-border" />
                <ArrowDown className="h-4 w-4 text-primary" />
                Kolqi lo lee y lo anota
                <span className="h-px w-10 bg-border" />
            </div>

            <div className={cn(panel, "p-4")}>
                <div className="flex items-center justify-between">
                    <span className="rounded-full bg-tint-peach px-2.5 py-1 text-[11px] font-extrabold text-[#C2410C] dark:text-[#FF9A6B]">
                        Por confirmar
                    </span>
                    <span className="text-[11px] font-semibold text-muted-foreground">Detectado en tu correo</span>
                </div>
                <div className="mt-3 flex items-center gap-3">
                    <CategoryDot icon={Coffee} tone={TONES.food} />
                    <div className="min-w-0 flex-1">
                        <p className="truncate font-extrabold text-foreground">Starbucks</p>
                        <p className="truncate text-xs text-muted-foreground">Comida · BCP Crédito ••1543</p>
                    </div>
                    <p className="font-black tabular-nums text-foreground">-S/. 24.50</p>
                </div>
                <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
                    <span className="flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary text-sm font-extrabold text-primary-foreground">
                        <Check className="h-4 w-4" /> Confirmar
                    </span>
                    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-muted-foreground">
                        <Pencil className="h-4 w-4" />
                    </span>
                </div>
            </div>
        </div>
    )
}

/** Anotar a mano se va dejando; con Kolqi los días siguen completos */
export function HabitTimeline() {
    const days = ["L", "M", "M", "J", "V", "S", "D"]
    const manual = [true, true, true, false, false, false, false]
    return (
        <div className={cn(panel, "space-y-5 p-6")}>
            {[
                { label: "Anotando a mano", row: manual, note: "Al tercer día se olvida un gasto. Luego otro." },
                { label: "Con Kolqi", row: days.map(() => true), note: "Los avisos del banco se anotan solos. Tú confirmas." },
            ].map((line) => (
                <div key={line.label} className="space-y-2.5">
                    <p className="text-sm font-extrabold text-foreground">{line.label}</p>
                    <div className="grid grid-cols-7 gap-2">
                        {line.row.map((ok, i) => (
                            <div key={i} className="space-y-1 text-center">
                                <span
                                    className={cn(
                                        "flex aspect-square items-center justify-center rounded-xl",
                                        ok ? "bg-primary text-primary-foreground" : "border border-dashed border-border text-muted-foreground/60"
                                    )}
                                >
                                    {ok ? <Check className="h-4 w-4" /> : <X className="h-3.5 w-3.5" />}
                                </span>
                                <span className="text-[10px] font-bold text-muted-foreground">{days[i]}</span>
                            </div>
                        ))}
                    </div>
                    <p className="text-xs text-muted-foreground">{line.note}</p>
                </div>
            ))}
        </div>
    )
}

export function VoiceMock() {
    const bars = [6, 14, 22, 12, 26, 18, 9, 20, 28, 14, 8, 18, 24, 10, 6]
    return (
        <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-2xl bg-muted/70 px-4 py-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FF5A1F] text-white">
                    <Mic className="h-4 w-4" />
                </span>
                <div className="flex h-8 flex-1 items-center gap-[3px]" aria-hidden>
                    {bars.map((h, i) => (
                        <span key={i} className="w-1 rounded-full bg-primary/70" style={{ height: h }} />
                    ))}
                </div>
            </div>
            <p className="px-1 text-sm italic text-muted-foreground">“Gasté 25 soles en taxi”</p>
            <MovementRow icon={Bus} tone={TONES.transport} title="Taxi" meta="Transporte · Efectivo" amount="-S/. 25.00" />
        </div>
    )
}

export function ScanMock() {
    return (
        <div className="grid grid-cols-[96px_1fr] gap-4">
            <div className="relative rounded-xl border border-border bg-white p-2.5 shadow-sm dark:bg-[#E8EDF7]">
                {[70, 50, 80, 40, 60, 30].map((w, i) => (
                    <span key={i} className="mb-1.5 block h-1.5 rounded-full bg-slate-300" style={{ width: `${w}%` }} />
                ))}
                <span className="mt-2 block h-2 w-3/4 rounded-full bg-slate-500" />
                <span className="absolute inset-x-1 top-1/2 h-0.5 rounded-full bg-[#FF5A1F] shadow-[0_0_8px_#FF5A1F]" />
            </div>
            <dl className="space-y-2 text-xs">
                {[
                    ["Comercio", "Tottus"],
                    ["Fecha", "28 nov."],
                    ["Total", "S/. 86.40"],
                    ["RUC", "20508565934"],
                ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2 border-b border-border/60 pb-1.5">
                        <dt className="text-muted-foreground">{k}</dt>
                        <dd className="font-extrabold text-foreground tabular-nums">{v}</dd>
                    </div>
                ))}
            </dl>
        </div>
    )
}

export function ChatMock() {
    return (
        <div className="space-y-2.5 text-sm">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-primary-foreground">
                ¿Cuánto gasté en comida este mes?
            </p>
            <p className="w-fit max-w-[90%] rounded-2xl rounded-bl-md bg-muted px-3.5 py-2 text-foreground">
                S/. 820.50, el 33% de tus gastos. Vas S/. 60 por debajo del mes pasado.
            </p>
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-primary-foreground">
                Lo de Rappi ponlo siempre en Delivery
            </p>
            <p className="w-fit max-w-[90%] rounded-2xl rounded-bl-md bg-muted px-3.5 py-2 text-foreground">Listo, lo recordaré.</p>
        </div>
    )
}

export function EmailMock() {
    return (
        <div className="space-y-2">
            {[
                { bank: "Interbank", text: "Consumo S/. 42.10 · Plaza Vea", done: true },
                { bank: "BBVA", text: "Consumo US$ 12.99 · Netflix", done: true },
                { bank: "Yape", text: "Enviaste S/. 30.00 a Rosa M.", done: false },
            ].map((n) => (
                <div key={n.text} className="flex items-center gap-3 rounded-2xl bg-muted/70 px-3.5 py-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-card text-[10px] font-black text-foreground ring-1 ring-border">
                        {n.bank.slice(0, 2).toUpperCase()}
                    </span>
                    <p className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">{n.text}</p>
                    <span
                        className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-extrabold",
                            n.done ? "bg-primary/12 text-primary" : "bg-tint-peach text-[#C2410C] dark:text-[#FF9A6B]"
                        )}
                    >
                        {n.done ? "Anotado" : "Por confirmar"}
                    </span>
                </div>
            ))}
        </div>
    )
}

function MovementRow({
    icon,
    tone,
    title,
    meta,
    amount,
    income = false,
}: {
    icon: typeof Coffee
    tone: string
    title: string
    meta: string
    amount: string
    income?: boolean
}) {
    return (
        <div className="flex items-center gap-3">
            <CategoryDot icon={icon} tone={tone} />
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-foreground">{title}</p>
                <p className="truncate text-xs text-muted-foreground">{meta}</p>
            </div>
            <p className={cn("text-sm font-black tabular-nums", income ? "text-emerald-600 dark:text-emerald-400" : "text-foreground")}>
                {amount}
            </p>
        </div>
    )
}

export function MovementsMock() {
    return (
        <div className="space-y-4">
            <div className="flex items-baseline justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Hoy</p>
                <p className="text-xs font-bold tabular-nums text-muted-foreground">-S/. 85.40</p>
            </div>
            <MovementRow icon={Coffee} tone={TONES.food} title="Starbucks" meta="Comida · BCP ••1543" amount="-S/. 24.50" />
            <MovementRow icon={Bus} tone={TONES.transport} title="Uber" meta="Transporte · BCP ••1543" amount="-S/. 18.90" />
            <MovementRow icon={ShoppingBag} tone={TONES.shop} title="Plaza Vea" meta="Supermercado · Interbank" amount="-S/. 42.00" />
            <MovementRow icon={Home} tone={TONES.home} title="Sueldo" meta="Ingreso · BCP Cuenta sueldo" amount="+S/. 3,500.00" income />
        </div>
    )
}

export function BudgetMock() {
    const rows = [
        { name: "Comida", spent: 820, limit: 1000, icon: Utensils, tone: TONES.food },
        { name: "Transporte", spent: 310, limit: 400, icon: Bus, tone: TONES.transport },
        { name: "Compras", spent: 455, limit: 400, icon: ShoppingBag, tone: TONES.shop },
    ]
    return (
        <div className="space-y-4">
            <div>
                <p className="text-xs font-bold text-muted-foreground">Te quedan este mes</p>
                <p className="text-3xl font-black tabular-nums text-foreground">S/. 1,549.40</p>
                <p className="text-xs text-muted-foreground">S/. 77 al día hasta fin de mes</p>
            </div>
            {rows.map((r) => {
                const pct = Math.round((r.spent / r.limit) * 100)
                const over = pct > 100
                return (
                    <div key={r.name} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                            <span className="font-bold text-foreground">{r.name}</span>
                            <span className={cn("text-xs font-extrabold tabular-nums", over ? "text-[#E2400C]" : "text-muted-foreground")}>
                                {over ? `Te pasaste S/. ${r.spent - r.limit}` : `${pct}%`}
                            </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                            <div
                                className={cn("h-full rounded-full", over ? "bg-[#FF5A1F]" : pct >= 80 ? "bg-amber-500" : "bg-primary")}
                                style={{ width: `${Math.min(100, pct)}%` }}
                            />
                        </div>
                    </div>
                )
            })}
        </div>
    )
}

export function GoalsMock() {
    const goals = [
        { name: "Fondo de emergencia", saved: 2100, target: 6000, icon: ShieldCheck, tone: TONES.transport },
        { name: "Viaje a Cusco", saved: 1350, target: 1800, icon: Plane, tone: TONES.travel },
    ]
    return (
        <div className="space-y-4">
            {goals.map((g) => {
                const pct = Math.round((g.saved / g.target) * 100)
                return (
                    <div key={g.name} className="space-y-2">
                        <div className="flex items-center gap-3">
                            <CategoryDot icon={g.icon} tone={g.tone} />
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-extrabold text-foreground">{g.name}</p>
                                <p className="text-xs text-muted-foreground tabular-nums">
                                    Faltan S/. {(g.target - g.saved).toLocaleString("en-US")} de S/. {g.target.toLocaleString("en-US")}
                                </p>
                            </div>
                            <span className="text-sm font-black tabular-nums text-foreground">{pct}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                            <div className="h-full rounded-full bg-[linear-gradient(90deg,#0032A8,#FF5A1F)]" style={{ width: `${pct}%` }} />
                        </div>
                    </div>
                )
            })}
        </div>
    )
}

export function LoansMock() {
    return (
        <div className="space-y-4">
            <div className="flex items-start justify-between">
                <div>
                    <p className="text-xs font-bold text-muted-foreground">Préstamo de Interbank</p>
                    <p className="text-2xl font-black tabular-nums text-foreground">S/. 6,480.00</p>
                    <p className="text-xs text-muted-foreground">por pagar · 9 de 24 cuotas pagadas</p>
                </div>
                <span className="rounded-full bg-tint-blue px-2.5 py-1 text-[11px] font-extrabold text-primary">Al día</span>
            </div>
            <div className="grid grid-cols-12 gap-1" aria-hidden>
                {Array.from({ length: 24 }, (_, i) => (
                    <span key={i} className={cn("h-2 rounded-full", i < 9 ? "bg-primary" : "bg-muted")} />
                ))}
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-muted/70 px-4 py-3 text-sm">
                <span className="font-bold text-foreground">Próxima cuota · 15 dic.</span>
                <span className="font-black tabular-nums text-foreground">S/. 432.00</span>
            </div>
        </div>
    )
}

/** Cuentas agrupadas por banco: Yape dentro del BCP, la tarjeta con su deuda aparte */
export function AccountsMock() {
    return (
        <div className="space-y-3">
            <div className="relative h-36 overflow-hidden rounded-2xl bg-[#0032A8] p-4 text-white">
                <div className="absolute -bottom-10 -right-6 h-32 w-56 rotate-[-12deg] rounded-[40%] bg-[#FF5A1F]" />
                <div className="relative flex h-full flex-col justify-between">
                    <div className="flex items-center justify-between text-xs font-bold">
                        <span>BCP Crédito</span>
                        <span className="opacity-80">VISA</span>
                    </div>
                    <div>
                        <p className="text-[11px] font-semibold opacity-80">Debes</p>
                        <p className="text-xl font-black tabular-nums">S/. 1,286.40</p>
                        <p className="text-[11px] font-semibold opacity-80">•••• 1543 · Cierra el 20</p>
                    </div>
                </div>
            </div>
            {[
                { name: "BCP", items: "Cuenta sueldo · Yape", amount: "S/. 4,120.00", color: "#002A8D" },
                { name: "Interbank", items: "Ahorros · Tunki", amount: "S/. 1,860.00", color: "#00A859" },
            ].map((b) => (
                <div key={b.name} className="flex items-center gap-3 rounded-2xl bg-muted/70 px-3.5 py-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full text-[10px] font-black text-white" style={{ backgroundColor: b.color }}>
                        {b.name.slice(0, 3).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-extrabold text-foreground">{b.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{b.items}</p>
                    </div>
                    <p className="text-sm font-black tabular-nums text-foreground">{b.amount}</p>
                </div>
            ))}
        </div>
    )
}

export { panel as mockPanel }
