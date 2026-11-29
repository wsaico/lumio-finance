/**
 * Única fuente de las cifras del Inicio (web y app). Puro, sin imports, para probarlo.
 *
 * Gasto/ingreso = dinero ya movido que cambia tu patrimonio. No cuentan transferencias,
 * préstamos, ajustes de saldo, aportes a metas ni movimientos programados.
 * Nunca se suman monedas distintas.
 */

export interface TxRow {
    amount: number | string
    transaction_type: string
    currency_code?: string | null
    transaction_date: string
    expense_category_id?: string | null
    loan_id?: string | null
    savings_goal_id?: string | null
    metadata?: Record<string, any> | null
}

export interface AccountRow {
    id: string
    name: string
    account_type: string
    currency_code: string
    current_balance: number | string
    used_balance?: number | string | null
    credit_limit?: number | string | null
    last_four_digits?: string | null
    bank_name?: string | null
    color?: string | null
    payment_due_day?: number | null
    closing_day?: number | null
}

export interface RuleRow {
    amount: number | string
    transaction_type: string
    currency_code?: string | null
    next_occurrence?: string | null
    description?: string | null
    rule_name?: string | null
}

export interface CategoryRow {
    id: string
    name: string
    color?: string | null
    icon?: string | null
    budget_rule?: string | null
}

export interface BudgetRow {
    amount: number | string
    currency_code?: string | null
    include_categories?: string[] | null
}

const PENDING_MODES = new Set(["SCHEDULED", "UPCOMING"])
const round = (n: number) => Math.round(n * 100) / 100

export function isLoanMovement(tx: Pick<TxRow, "loan_id" | "metadata">) {
    return Boolean(
        tx.loan_id || tx.metadata?.isLoanMovement || String(tx.metadata?.mode || "").startsWith("LOAN_")
    )
}

/** Devuelve el tipo contable real del movimiento, o null si no es ingreso ni gasto. */
export function flowOf(tx: TxRow): "INCOME" | "EXPENSE" | null {
    if (tx.transaction_type !== "INCOME" && tx.transaction_type !== "EXPENSE") return null
    if (isLoanMovement(tx) || tx.savings_goal_id) return null
    if (tx.metadata?.isBalanceAdjustment) return null
    if (PENDING_MODES.has(tx.metadata?.mode) || tx.metadata?.loanStatus === "PENDING") return null
    return tx.transaction_type
}

/** Marca como "OTHER" lo que no es ingreso ni gasto real, para los análisis existentes. */
export function neutralizeNonFlows<T extends Partial<TxRow>>(rows: T[]): T[] {
    return rows.map((row) =>
        (row.transaction_type === "INCOME" || row.transaction_type === "EXPENSE") && !flowOf(row as TxRow)
            ? { ...row, transaction_type: "OTHER" }
            : row
    )
}

/** Fecha local YYYY-MM-DD en la zona del usuario. */
export function localDay(iso: string | Date, timeZone: string) {
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(iso))
}

function shiftMonth(month: string, delta: number) {
    const [y, m] = month.split("-").map(Number)
    const d = new Date(Date.UTC(y, m - 1 + delta, 1))
    return d.toISOString().slice(0, 7)
}

const daysInMonth = (month: string) => {
    const [y, m] = month.split("-").map(Number)
    return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

/** Cuentas que forman el colchón: inversión o con "ahorro" en el nombre. */
export const isSavingsAccount = (a: Pick<AccountRow, "name" | "account_type">) =>
    a.account_type === "INVESTMENT" || /ahorro|emergencia|colch[oó]n/i.test(a.name)

export const CUSHION_TARGET_MONTHS = 6

export function buildOverview(input: {
    today: string
    timeZone: string
    currency: string
    transactions: TxRow[]
    accounts: AccountRow[]
    rules: RuleRow[]
    categories: CategoryRow[]
    budgets: BudgetRow[]
    enabledCurrencies?: string[]
}) {
    const { today, timeZone, currency } = input
    const month = today.slice(0, 7)
    const day = Number(today.slice(8, 10))
    const inCurrency = (code?: string | null) => (code || currency) === currency

    const history = Array.from({ length: 6 }, (_, i) => ({
        month: shiftMonth(month, i - 5),
        income: 0,
        expense: 0,
    }))
    const byMonth = new Map(history.map((h) => [h.month, h]))
    const spentByCategory = new Map<string, number>()
    const needsByMonth = new Map<string, number>()
    // Una fila por cada moneda distinta de la principal: nunca se suman entre sí
    const others = new Map<string, { spent: number; income: number }>()
    const other = (code: string) => {
        if (!others.has(code)) others.set(code, { spent: 0, income: 0 })
        return others.get(code)!
    }
    for (const code of input.enabledCurrencies || []) if (code !== currency) other(code)
    const needIds = new Set(input.categories.filter((c) => c.budget_rule === "NEED").map((c) => c.id))
    let previousSameDays = 0

    for (const tx of input.transactions) {
        const flow = flowOf(tx)
        if (!flow) continue
        const date = localDay(tx.transaction_date, timeZone)
        if (date > today) continue
        const amount = Math.abs(Number(tx.amount) || 0)
        const txMonth = date.slice(0, 7)

        if (!inCurrency(tx.currency_code)) {
            if (txMonth === month) other(tx.currency_code as string)[flow === "INCOME" ? "income" : "spent"] += amount
            continue
        }

        const bucket = byMonth.get(txMonth)
        if (bucket) bucket[flow === "INCOME" ? "income" : "expense"] += amount
        if (flow !== "EXPENSE") continue

        if (txMonth === month) {
            const key = tx.expense_category_id || ""
            spentByCategory.set(key, (spentByCategory.get(key) || 0) + amount)
        }
        if (txMonth === shiftMonth(month, -1) && Number(date.slice(8, 10)) <= day) previousSameDays += amount
        if (tx.expense_category_id && needIds.has(tx.expense_category_id)) {
            needsByMonth.set(txMonth, (needsByMonth.get(txMonth) || 0) + amount)
        }
    }

    const current = byMonth.get(month)!
    const monthEnd = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`

    // Pagos programados que aún faltan este mes (incluye los vencidos sin pagar)
    const upcoming = input.rules
        .filter(
            (r) =>
                r.transaction_type === "EXPENSE" &&
                inCurrency(r.currency_code) &&
                r.next_occurrence &&
                r.next_occurrence.slice(0, 10) <= monthEnd
        )
        .map((r) => ({
            title: r.description || r.rule_name || "Pago programado",
            amount: Number(r.amount) || 0,
            dueDate: r.next_occurrence!.slice(0, 10),
        }))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    const toPay = upcoming.reduce((s, r) => s + r.amount, 0)

    const free = current.income - current.expense - toPay
    const daysLeft = daysInMonth(month) - day + 1

    const accounts = input.accounts.map((a) => {
        const isCredit = a.account_type === "CREDIT_CARD"
        return {
            id: a.id,
            name: a.name,
            type: a.account_type,
            currency: a.currency_code,
            bankName: a.bank_name || null,
            color: a.color || null,
            lastFour: a.last_four_digits || null,
            // En crédito se muestra lo que se debe, nunca un "saldo"
            amount: isCredit
                ? Math.abs(Number(a.used_balance ?? a.current_balance) || 0)
                : Number(a.current_balance) || 0,
            isCredit,
            isSavings: !isCredit && isSavingsAccount(a),
            paymentDueDay: a.payment_due_day || null,
            creditLimit: Number(a.credit_limit) || 0,
            closingDay: a.closing_day || null,
        }
    })
    const own = accounts.filter((a) => !a.isCredit && a.currency === currency)

    // Colchón: ahorro / gasto básico mensual de los meses cerrados con datos
    const closed = history.slice(0, 5).filter((h) => h.expense > 0).slice(-3)
    const needs = closed.map((h) => needsByMonth.get(h.month) || h.expense)
    const monthlyBasic = needs.length ? needs.reduce((s, n) => s + n, 0) / needs.length : 0
    const savingsAccounts = own.filter((a) => a.isSavings)
    const saved = savingsAccounts.reduce((s, a) => s + a.amount, 0)
    const cushion =
        savingsAccounts.length === 0
            ? { available: false as const, reason: "Crea una cuenta de ahorro (con \"Ahorro\" en el nombre)." }
            : monthlyBasic <= 0
              ? { available: false as const, reason: "Falta un mes completo de gastos para calcularlo." }
              : {
                    available: true as const,
                    saved: round(saved),
                    months: Math.round((saved / monthlyBasic) * 10) / 10,
                    targetMonths: CUSHION_TARGET_MONTHS,
                    missing: round(Math.max(0, monthlyBasic * CUSHION_TARGET_MONTHS - saved)),
                }

    const categories = Array.from(spentByCategory, ([id, spent]) => {
        const category = input.categories.find((c) => c.id === id)
        // Solo un presupuesto exclusivo de la categoría es un límite comparable
        const budget = input.budgets.find(
            (b) => inCurrency(b.currency_code) && b.include_categories?.length === 1 && b.include_categories[0] === id
        )
        return {
            id,
            name: category?.name || "Sin categoría",
            color: category?.color || "#94A3B8",
            icon: category?.icon || "tag",
            spent: round(spent),
            limit: budget ? Number(budget.amount) : null,
        }
    }).sort((a, b) => b.spent - a.spent)

    // Moneda principal sin nada y otra con datos: las cifras saldrían en cero sin explicación
    // Mandan las cuentas: un movimiento suelto en la moneda principal (p. ej. un préstamo)
    // no debe ocultar el aviso cuando todo tu dinero está en otra moneda
    const hasBaseData = input.accounts.length > 0
        ? input.accounts.some((a) => a.currency_code === currency)
        : input.transactions.some((t) => inCurrency(t.currency_code))
    const currencyHint = hasBaseData
        ? null
        : input.accounts.find((a) => a.currency_code && a.currency_code !== currency)?.currency_code ||
          input.transactions.find((t) => t.currency_code && t.currency_code !== currency)?.currency_code ||
          null

    return {
        currencyHint,
        currency,
        month,
        hasData: current.income > 0 || current.expense > 0,
        income: round(current.income),
        spent: round(current.expense),
        toPay: round(toPay),
        free: round(free),
        daysLeft,
        // Sin ingresos registrados no se puede decir cuánto "queda"
        perDay: current.income > 0 ? round(Math.max(0, free) / daysLeft) : null,
        changeVsPrevious:
            previousSameDays > 0 ? Math.round(((current.expense - previousSameDays) / previousSameDays) * 100) : null,
        history: history.map((h) => ({ month: h.month, income: round(h.income), expense: round(h.expense) })),
        upcoming,
        categories,
        accounts,
        totalInAccounts: round(own.reduce((s, a) => s + a.amount, 0)),
        cushion,
        otherCurrencies: Array.from(others, ([code, totals]) => ({
            code,
            spent: round(totals.spent),
            income: round(totals.income),
            inAccounts: round(
                accounts.filter((a) => !a.isCredit && a.currency === code).reduce((s, a) => s + a.amount, 0)
            ),
        })),
    }
}

export type Overview = ReturnType<typeof buildOverview>
