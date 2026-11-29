import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { buildSetup, monthlyFor, suggestBudget } from "../lib/onboarding.ts"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
const answers = {
    habit: "QUIT", country: "PE", currency: "PEN", timezone: "America/Lima",
    income: 3000, goal: "TRAVEL", goalAmount: 2400, goalMonths: 12, wantsBudget: true, budgetAmount: 2400,
}

test("la copia nativa es idéntica", () => {
    assert.equal(read("mobile/src/lib/onboarding.ts"), read("lib/onboarding.ts"))
})

test("el presupuesto sugerido sale del ingreso y aparta el 20%", () => {
    assert.deepEqual(suggestBudget(3000), { amount: 2400, saving: 600 })
    assert.deepEqual(suggestBudget(2555), { amount: 2040, saving: 515 })
    assert.equal(suggestBudget(0), null)
    assert.equal(monthlyFor(2400, 12), 200)
})

test("solo se crea lo que el usuario pidió", () => {
    const setup = buildSetup(answers, "2026-11-29")
    assert.equal(setup.budget.amount, 2400)
    assert.equal(setup.budget.budgetMonth, 11)
    assert.equal(setup.goal.targetDate, "2027-11-29")
    const none = buildSetup({ ...answers, goal: "NONE", wantsBudget: false }, "2026-11-29")
    assert.equal(none.goal, null)
    assert.equal(none.budget, null)
    assert.equal(none.preferences.onboarding_completed, true)
})
