/**
 * Lecturas de préstamos que muestran la web y la app: próxima cuota, lo que
 * viene y cuánto hay en cada moneda. La app nativa tiene una copia idéntica en
 * mobile/src/lib/loan-insights.ts.
 */
export interface LoanLike {
    id: string
    contactName: string
    status: string
    outstandingBalance: number
    originalAmount: number
    currencyCode: string
    dueDate?: string
    installments?: {
        installmentNumber: number
        dueDate: string
        totalAmount: number
        principalAmount?: number
        interestAmount?: number
        status: string
    }[]
}

export interface NextInstallment {
    number: number
    count: number
    amount: number
    /** Parte de la cuota que es interés */
    interest: number
    dueDate: string | null
    /** Días que faltan; negativo si ya venció */
    days: number | null
}

export const isSettled = (loan: LoanLike) =>
    loan.status === "PAID" || loan.status === "COLLECTED" || loan.outstandingBalance <= 0.009

export const isOpen = (loan: LoanLike) => !isSettled(loan) && loan.status !== "CANCELLED"

export function daysUntil(date: string | null | undefined, now: Date = new Date()): number | null {
    const [year, month, day] = String(date || "").slice(0, 10).split("-").map(Number)
    if (!year || !month || !day) return null
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    return Math.round((new Date(year, month - 1, day).getTime() - today.getTime()) / 86_400_000)
}

export function nextInstallment(loan: LoanLike, now?: Date): NextInstallment | null {
    if (!isOpen(loan)) return null
    const schedule = [...(loan.installments || [])].sort((a, b) => a.installmentNumber - b.installmentNumber)
    const pending = schedule.find((item) => item.status !== "PAID" && item.status !== "CANCELLED")
    const dueDate = pending?.dueDate || loan.dueDate || null
    const interest = pending?.interestAmount || 0
    return {
        number: pending?.installmentNumber || 1,
        count: Math.max(1, schedule.length),
        // El saldo es solo capital: la cuota nunca pasa de ese saldo más su interés
        amount: pending ? Math.min(pending.totalAmount, loan.outstandingBalance + interest) : loan.outstandingBalance,
        interest,
        dueDate,
        days: daysUntil(dueDate, now),
    }
}

export function dueLabel(days: number | null): string {
    if (days === null) return "Sin fecha"
    if (days < -1) return `Venció hace ${Math.abs(days)} días`
    if (days === -1) return "Venció ayer"
    if (days === 0) return "Vence hoy"
    if (days === 1) return "Vence mañana"
    return `En ${days} días`
}

/** Las próximas cuotas de los préstamos abiertos, la más urgente primero */
export function upcomingInstallments<T extends LoanLike>(loans: T[], limit = 4, now?: Date) {
    return loans
        .map((loan) => ({ loan, next: nextInstallment(loan, now) }))
        .filter((item): item is { loan: T; next: NextInstallment } => item.next !== null && item.next.days !== null)
        .sort((a, b) => (a.next.days as number) - (b.next.days as number))
        .slice(0, limit)
}

/** Saldo pendiente tal como se pactó, sin convertir */
export function totalsByCurrency(loans: LoanLike[]) {
    const totals: Record<string, number> = {}
    for (const loan of loans.filter(isOpen)) {
        totals[loan.currencyCode] = Math.round(((totals[loan.currencyCode] || 0) + loan.outstandingBalance) * 100) / 100
    }
    return Object.entries(totals).map(([code, amount]) => ({ code, amount }))
}
