import test from "node:test"
import assert from "node:assert/strict"
import { buildCategoryIndex, calculateBudgetSpent } from "../lib/budgets.ts"

const budget = { budget_year: 2026, budget_month: 11, currency_code: "PEN" }
const tx = (amount, metadata) => ({
    amount,
    currency_code: "PEN",
    transaction_type: "EXPENSE",
    transaction_date: "2026-11-10T12:00:00Z",
    metadata,
})

test("prestar dinero o ajustar un saldo no gasta el presupuesto", () => {
    const rows = [tx(100), tx(4500, { isLoanMovement: true }), tx(30, { isBalanceAdjustment: true }), tx(20, { mode: "UPCOMING" })]
    const index = buildCategoryIndex([])
    assert.equal(calculateBudgetSpent(budget, rows, index, {}, "America/Lima"), 100)
    assert.equal(calculateBudgetSpent({ ...budget, include_loaned: true }, rows, index, {}, "America/Lima"), 4600)
})
