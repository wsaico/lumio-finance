import { cardRing, resolveCardColors } from "@/lib/card-brands"

export interface CardAccount {
    id: string
    name: string
    accountType: string
    currencyCode: string
    currentBalance?: unknown
    creditLimit?: unknown
    usedBalance?: unknown
    lastFourDigits?: string | null
    closingDay?: string | number | null
    bankName?: string | null
    color?: string | null
}

const TYPE_LABELS: Record<string, string> = {
    CREDIT_CARD: "Tarjeta de crédito",
    BANK: "Cuenta bancaria",
    CASH: "Efectivo",
    DIGITAL: "Billetera",
    INVESTMENT: "Inversión",
}

/**
 * La cara de una tarjeta, igual que en la app: la misma en Inicio y en Tarjetas.
 * Rellena a su contenedor, que debe ser `relative` y recortar las esquinas.
 */
export function CardFace({
    account,
    allAccounts,
    money,
    footer,
}: {
    account: CardAccount
    allAccounts: CardAccount[]
    money: (amount: number, currency: string) => string
    footer?: React.ReactNode
}) {
    const colors = resolveCardColors(account)
    const isCredit = account.accountType === "CREDIT_CARD"
    const used = Math.abs(Number(account.usedBalance || 0))
    const amount = isCredit ? Math.max(0, Number(account.creditLimit || 0) - used) : Number(account.currentBalance || 0)
    const ring = cardRing(account, allAccounts)

    return (
        <div
            className="absolute inset-0 text-white"
            style={{ background: `linear-gradient(135deg, ${colors.base} 0%, ${colors.deep} 100%)` }}
        >
            <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 280 175" preserveAspectRatio="none">
                <path d="M 196 0 C 168 65, 230 112, 180 175 L 280 175 L 280 0 Z" fill={colors.wave} opacity="0.7" />
            </svg>

            <div className="relative h-full p-4 flex flex-col justify-between">
                <div className="min-w-0">
                    <p className="font-black truncate">{account.name}</p>
                    <p className="text-[11px] font-semibold text-white/90 truncate">
                        {TYPE_LABELS[account.accountType] || "Cuenta"} ·{" "}
                        {account.lastFourDigits ? `•••• ${account.lastFourDigits}` : account.currencyCode}
                    </p>
                </div>

                <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                        <p className="text-[11px] text-white/85">{isCredit ? "Disponible" : "Saldo"}</p>
                        <p className="text-2xl font-black tabular-nums leading-tight whitespace-nowrap">
                            {money(amount, account.currencyCode)}
                        </p>
                        {isCredit && (
                            <p className="text-[11px] font-semibold text-white/90 whitespace-nowrap">
                                Deuda: {money(used, account.currencyCode)}
                            </p>
                        )}
                    </div>
                    {ring && (
                        <div className="flex flex-col items-center gap-0.5 shrink-0">
                            <div
                                className="h-[52px] w-[52px] rounded-full p-[5px]"
                                style={{ background: `conic-gradient(#fff ${ring.percent}%, rgba(255,255,255,0.3) 0)` }}
                            >
                                <div
                                    className="h-full w-full rounded-full flex items-center justify-center text-[11px] font-black"
                                    style={{ background: colors.deep }}
                                >
                                    {ring.percent}%
                                </div>
                            </div>
                            <span className="text-[10px] font-bold text-white/90">{ring.label}</span>
                        </div>
                    )}
                </div>

                <div className="flex items-center justify-between gap-2 min-h-[28px]">
                    <p className="text-[11px] font-semibold text-white/90 truncate">
                        {isCredit && account.closingDay ? `Cierre día ${account.closingDay}` : account.bankName || ""}
                    </p>
                    {footer}
                </div>
            </div>
        </div>
    )
}
