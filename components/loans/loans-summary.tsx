"use client"

import { AlertCircle, ArrowDownLeft, ArrowUpRight, Plus } from "lucide-react"
import { useFormat } from "@/hooks/useFormat"
import { useSettingsStore } from "@/hooks/useSettingsStore"
import { Button } from "@/components/ui/button"

type CurrencyTotal = { code: string; amount: number }

interface LoansSummaryProps {
    summary: {
        totalReceivable: number
        totalPayable: number
        receivableByCurrency: CurrencyTotal[]
        payableByCurrency: CurrencyTotal[]
        currencyCode: string
        /** Aviso cuando la conversión no es de fiar */
        rateNotice: string | null
    }
    onCreateLoan: () => void
}

export function LoansSummary({ summary, onCreateLoan }: LoansSummaryProps) {
    const { formatMoney } = useFormat()
    const { isBalanceVisible } = useSettingsStore()
    const money = (value: number, code = summary.currencyCode) =>
        isBalanceVisible ? formatMoney(value, code) : "••••"

    const net = summary.totalReceivable - summary.totalPayable
    const sides = [
        { label: "Te deben", icon: ArrowDownLeft, total: summary.totalReceivable, byCurrency: summary.receivableByCurrency },
        { label: "Debes", icon: ArrowUpRight, total: summary.totalPayable, byCurrency: summary.payableByCurrency },
    ]
    const converted = [...summary.receivableByCurrency, ...summary.payableByCurrency].some(
        (item) => item.code !== summary.currencyCode
    )

    return (
        <div className="space-y-3">
            <section className="bg-primary bg-brand-gradient rounded-[1.75rem] p-5 text-white shadow-xl shadow-primary/15 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <p className="text-xs font-bold text-white/80">
                            {net >= 0 ? "A tu favor en préstamos" : "Debes más de lo que te deben"}
                        </p>
                        <p className="mt-1 text-4xl font-black tracking-tight tabular-nums">{money(Math.abs(net))}</p>
                        {converted && (
                            <p className="mt-1 text-[11px] font-semibold text-white/75">
                                Convertido a {summary.currencyCode} con tu tipo de cambio
                            </p>
                        )}
                    </div>
                    <Button
                        type="button"
                        onClick={onCreateLoan}
                        className="h-11 gap-2 rounded-full bg-white px-5 text-sm font-extrabold text-primary hover:bg-white/95"
                    >
                        <Plus className="h-4 w-4 stroke-[2.75]" />
                        Nuevo préstamo
                    </Button>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {sides.map(({ label, icon: Icon, total, byCurrency }) => (
                        <div key={label} className="rounded-2xl bg-white/15 p-4">
                            <p className="flex items-center gap-1.5 text-xs font-bold text-white/85">
                                <Icon className="h-3.5 w-3.5" />
                                {label}
                            </p>
                            <p className="mt-0.5 text-xl font-black tabular-nums">{money(total)}</p>
                            {byCurrency.some((item) => item.code !== summary.currencyCode) && (
                                <p className="mt-2 flex flex-wrap gap-1.5">
                                    {byCurrency.map((item) => (
                                        <span
                                            key={item.code}
                                            className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
                                        >
                                            {money(item.amount, item.code)}
                                        </span>
                                    ))}
                                </p>
                            )}
                        </div>
                    ))}
                </div>
            </section>

            {summary.rateNotice && (
                <p className="flex items-start gap-2 rounded-2xl border border-brand-orange/30 bg-brand-orange/10 px-4 py-3 text-xs font-semibold text-foreground">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange" />
                    {summary.rateNotice}
                </p>
            )}
        </div>
    )
}
