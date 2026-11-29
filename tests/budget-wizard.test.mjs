import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { amountIdeas, dailyAllowance, suggestedName, targetOf } from "../lib/budget-wizard.ts"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

test("la copia nativa es idéntica", () => {
    assert.equal(read("mobile/src/lib/budget-wizard.ts"), read("lib/budget-wizard.ts"))
})

test("los montos propuestos salen del gasto real", () => {
    assert.deepEqual(amountIdeas([{ year: 2026, month: 10, spent: 0 }]), [])
    const ideas = amountIdeas([{ year: 2026, month: 10, spent: 800 }, { year: 2026, month: 9, spent: 1200 }])
    assert.deepEqual(ideas.map((idea) => idea.amount), [1000, 900, 1150])
})

test("el diario se reparte entre los días que quedan", () => {
    assert.deepEqual(dailyAllowance(300, 100, 2026, 11, new Date(2026, 10, 29)), { days: 2, perDay: 100 })
    assert.equal(dailyAllowance(300, 0, 2026, 12, new Date(2026, 10, 29)).days, 31)
})

test("cada tipo de tope se reconoce y se nombra", () => {
    assert.equal(targetOf({ budgetScope: "ACCOUNT" }), "ACCOUNT")
    assert.equal(targetOf({ includeCategories: ["a"] }), "CATEGORY")
    assert.equal(suggestedName("CATEGORY", ["Comida", "Taxi"], "PEN", false), "Tope: Comida y 1 más")
    assert.equal(suggestedName("ALL", [], "USD", true), "Gasto del mes en USD (Empresa)")
})
