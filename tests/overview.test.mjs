import { test } from "node:test"
import assert from "node:assert/strict"

const { buildOverview, flowOf } = await import("../lib/finance/overview.ts")

const tx = (day, type, amount, extra = {}) => ({
    transaction_date: `${day}T17:00:00Z`,
    transaction_type: type,
    amount,
    currency_code: "PEN",
    ...extra,
})
const account = (name, balance, extra = {}) => ({
    id: name,
    name,
    account_type: "BANK",
    currency_code: "PEN",
    current_balance: balance,
    ...extra,
})
const build = (extra) =>
    buildOverview({
        today: "2026-11-19",
        timeZone: "America/Lima",
        currency: "PEN",
        transactions: [],
        accounts: [],
        rules: [],
        categories: [{ id: "food", name: "Comida", budget_rule: "NEED" }],
        budgets: [],
        ...extra,
    })

test("préstamos, transferencias, metas, ajustes y programados no son gasto ni ingreso", () => {
    for (const row of [
        tx("2026-11-01", "EXPENSE", 1, { loan_id: "l" }),
        tx("2026-11-01", "INCOME", 1, { metadata: { mode: "LOAN_BORROWED" } }),
        tx("2026-11-01", "TRANSFER", 1),
        tx("2026-11-01", "EXPENSE", 1, { savings_goal_id: "g" }),
        tx("2026-11-01", "EXPENSE", 1, { metadata: { isBalanceAdjustment: true } }),
        tx("2026-11-01", "EXPENSE", 1, { metadata: { mode: "UPCOMING" } }),
    ]) {
        assert.equal(flowOf(row), null, JSON.stringify(row))
    }
})

test("avisa si la moneda principal no tiene cuentas, aunque haya un préstamo en esa moneda", () => {
    const result = build({
        currency: "USD",
        accounts: [account("BCP", 6421)],
        transactions: [tx("2026-11-10", "INCOME", 45, { currency_code: "USD", metadata: { isLoanMovement: true } })],
    })
    assert.equal(result.currencyHint, "PEN")
    assert.equal(build({ accounts: [account("BCP", 100)] }).currencyHint, null)
})

test("suma todo el mes, no una muestra, y calcula lo que queda", () => {
    const many = Array.from({ length: 50 }, () => tx("2026-11-05", "EXPENSE", 10, { expense_category_id: "food" }))
    const result = build({
        transactions: [tx("2026-11-01", "INCOME", 3000), ...many, tx("2026-11-02", "EXPENSE", 4500, { loan_id: "l" })],
        rules: [
            { transaction_type: "EXPENSE", amount: 300, next_occurrence: "2026-11-25", currency_code: "PEN" },
            { transaction_type: "EXPENSE", amount: 999, next_occurrence: "2026-12-02", currency_code: "PEN" },
        ],
        budgets: [{ amount: 400, include_categories: ["food"] }],
    })
    assert.equal(result.spent, 500)
    assert.equal(result.income, 3000)
    assert.equal(result.toPay, 300)
    assert.equal(result.free, 2200)
    assert.equal(result.daysLeft, 12)
    assert.equal(result.perDay, 183.33)
    assert.deepEqual([result.categories[0].spent, result.categories[0].limit], [500, 400])
})

test("no mezcla monedas ni inventa datos", () => {
    const result = build({
        transactions: [tx("2026-11-05", "EXPENSE", 20, { currency_code: "USD" })],
        accounts: [account("BCP", 100), account("Dólares", 50, { currency_code: "USD" })],
    })
    assert.equal(result.spent, 0)
    assert.deepEqual(result.otherCurrencies, [{ code: "USD", spent: 20, income: 0, inAccounts: 50 }])
    assert.equal(result.totalInAccounts, 100)
    assert.equal(result.perDay, null)
    assert.equal(result.changeVsPrevious, null)
    assert.equal(result.cushion.available, false)
})

test("compara los mismos días y calcula el colchón solo con ahorro", () => {
    const result = build({
        transactions: [
            tx("2026-11-10", "EXPENSE", 80),
            tx("2026-10-10", "EXPENSE", 100),
            tx("2026-10-28", "EXPENSE", 900),
        ],
        accounts: [
            account("Ahorro BCP", 3000),
            account("Yape", 500),
            account("Visa", -800, { account_type: "CREDIT_CARD", used_balance: 800 }),
        ],
    })
    assert.equal(result.changeVsPrevious, -20)
    assert.equal(result.cushion.saved, 3000)
    assert.equal(result.cushion.months, 3)
    assert.equal(result.totalInAccounts, 3500)
    const visa = result.accounts.find((a) => a.name === "Visa")
    assert.deepEqual([visa.isCredit, visa.amount], [true, 800])
})
