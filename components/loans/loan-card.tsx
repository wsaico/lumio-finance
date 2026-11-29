"use client"

import { ArrowDownLeft, ArrowUpRight, CheckCircle2, ChevronRight } from "lucide-react"
import type { AccountPayable, AccountReceivable } from "@/types/loans"
import { cn } from "@/lib/utils"
import { dueLabel, isSettled, nextInstallment } from "@/lib/loan-insights"
import { useFormat } from "@/hooks/useFormat"
import { useSettingsStore } from "@/hooks/useSettingsStore"
import { useExchangeRates } from "@/hooks/useExchangeRates"

interface LoanCardProps {
    loan: AccountReceivable | AccountPayable
    kind: "RECEIVABLE" | "PAYABLE"
    onRegisterPayment: () => void
    onViewDetails: () => void
}

export const initialsOf = (name: string) =>
    (name || "?")
        .split(" ")
        .filter(Boolean)
        .map((word) => word[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()

export function LoanCard({ loan, kind, onRegisterPayment, onViewDetails }: LoanCardProps) {
    const { formatMoney } = useFormat()
    const { isBalanceVisible, currencyCode: base } = useSettingsStore()
    const { convert } = useExchangeRates()

    const lent = kind === "RECEIVABLE"
    const done = isSettled(loan)
    const next = nextInstallment(loan)
    const late = !done && (loan.status === "OVERDUE" || (next?.days ?? 0) < 0)
    const percent = Math.round(Math.min(100, Math.max(0, loan.percentPaid || 0)))
    const money = (value: number, code = loan.currencyCode) =>
        isBalanceVisible ? formatMoney(value, code) : "••••"
    const tone = done ? "bg-emerald-500" : late ? "bg-rose-500" : lent ? "bg-primary" : "bg-brand-orange"
    const status = done
        ? lent ? "Cobrado" : "Pagado"
        : late ? "Vencido" : loan.status === "PARTIAL" ? "En curso" : "Pendiente"
    // Con pocas cuotas se ve cada una; con muchas, una barra continua
    const segments = next && next.count > 1 && next.count <= 12 ? next.count : 0

    return (
        <article className="card-modern flex flex-col gap-4 p-4 sm:p-5 transition-all hover:-translate-y-0.5 hover:shadow-lg">
            <button type="button" onClick={onViewDetails} className="space-y-4 text-left">
                <div className="flex items-center gap-3">
                    <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-black text-white", tone)}>
                        {done ? <CheckCircle2 className="h-5 w-5" /> : initialsOf(loan.contactName)}
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-extrabold text-foreground">{loan.contactName}</span>
                        <span className="block text-[11px] font-semibold text-muted-foreground">
                            {lent ? "Te debe" : "Le debes"} · {loan.currencyCode}
                        </span>
                    </span>
                    <span
                        className={cn(
                            "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold",
                            done
                                ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                                : late
                                  ? "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                                  : "bg-muted text-muted-foreground"
                        )}
                    >
                        {status}
                    </span>
                </div>

                <span className="block">
                    <span className="block text-2xl font-black tracking-tight tabular-nums text-foreground">
                        {money(done ? loan.originalAmount : loan.outstandingBalance)}
                    </span>
                    <span className="block text-xs font-semibold tabular-nums text-muted-foreground">
                        {done ? "Total saldado" : `de ${money(loan.originalAmount)}`}
                        {!done && loan.currencyCode !== base && isBalanceVisible && (
                            <> · ≈ {formatMoney(convert(loan.outstandingBalance, loan.currencyCode, base), base)}</>
                        )}
                    </span>
                </span>

                <span className="block space-y-1.5">
                    {segments > 0 ? (
                        <span className="flex gap-1">
                            {Array.from({ length: segments }, (_, index) => (
                                <span
                                    key={index}
                                    className={cn("h-2 flex-1 rounded-full", index < (next?.number ?? 1) - 1 ? tone : "bg-muted")}
                                />
                            ))}
                        </span>
                    ) : (
                        <span className="block h-2 overflow-hidden rounded-full bg-muted">
                            <span
                                className={cn("block h-full rounded-full transition-all duration-700", tone)}
                                style={{ width: `${done ? 100 : percent}%` }}
                            />
                        </span>
                    )}
                    <span className="flex justify-between text-[11px] font-semibold text-muted-foreground">
                        <span>{done ? 100 : percent}% {lent ? "cobrado" : "pagado"}</span>
                        {next && <span className={cn(late && "font-bold text-rose-500")}>{dueLabel(next.days)}</span>}
                    </span>
                </span>

                {next && (
                    <span className="flex items-center justify-between rounded-2xl bg-muted/50 px-3 py-2.5 text-xs">
                        <span className="font-semibold text-muted-foreground">
                            {next.count > 1 ? `Cuota ${next.number} de ${next.count}` : "Pago único"}
                        </span>
                        <span className="font-black tabular-nums text-foreground">{money(next.amount)}</span>
                    </span>
                )}
            </button>

            <div className="mt-auto flex gap-2">
                {!done && (
                    <button
                        type="button"
                        onClick={onRegisterPayment}
                        className={cn(
                            "flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full text-xs font-extrabold text-white transition-all active:scale-[0.98]",
                            lent ? "bg-primary hover:bg-primary/90" : "bg-highlight hover:bg-highlight/90"
                        )}
                    >
                        {lent ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                        {lent ? "Registrar cobro" : "Registrar pago"}
                    </button>
                )}
                <button
                    type="button"
                    onClick={onViewDetails}
                    className={cn(
                        "flex h-10 items-center justify-center gap-1 rounded-full bg-muted/60 px-4 text-xs font-bold text-foreground hover:bg-muted",
                        done && "flex-1"
                    )}
                >
                    Detalles
                    <ChevronRight className="h-3.5 w-3.5" />
                </button>
            </div>
        </article>
    )
}
