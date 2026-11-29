import test from "node:test"
import assert from "node:assert/strict"
import { applyDynamicTotals, renewBudgets } from "../lib/server/budget-cycle.ts"

const base = { budget_year: 2026, budget_month: 11, currency_code: "PEN", include_categories: [], account_ids: [] }

test("el presupuesto dinámico suma los topes del mismo mes y moneda", () => {
    const list = applyDynamicTotals(
        [
            { ...base, amount: 1000, is_dynamic: true },
            { ...base, amount: 300, include_categories: ["a"] },
            { ...base, amount: 200, include_categories: ["b"] },
            { ...base, amount: 999, include_categories: ["c"], currency_code: "USD" },
        ],
        () => "PERSONAL"
    )
    assert.equal(list[0].amount, 500)
})

test("renovar copia solo lo que falta y tiene renovación", async () => {
    const rows = [
        { ...base, id: "1", name: "Comida", budget_month: 10, auto_renew: true, profile_scope: "PERSONAL" },
        { ...base, id: "2", name: "Viajes", budget_month: 10, auto_renew: false, profile_scope: "PERSONAL" },
        { ...base, id: "3", name: "Casa", budget_month: 10, auto_renew: true, profile_scope: "PERSONAL" },
        { ...base, id: "4", name: "Casa", budget_month: 11, auto_renew: true, profile_scope: "PERSONAL" },
    ]
    let inserted = []
    const query = { select: () => query, eq: () => query, in: () => query, then: (done) => done({ data: rows }) }
    const client = { from: () => ({ ...query, insert: async (value) => ((inserted = value), {}) }) }
    await renewBudgets(client, "u", 2026, 11)
    assert.deepEqual(inserted.map((b) => [b.name, b.budget_month, b.id]), [["Comida", 11, undefined]])
})
