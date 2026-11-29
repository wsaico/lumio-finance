import test from "node:test"
import assert from "node:assert/strict"
import { buildProposal, createSchema, parseCreateWithoutModel } from "../lib/ai/actions.ts"
import { interpretWithoutModel } from "../lib/ai/assistant.ts"

const today = "2026-11-28"
const request = (data) => createSchema.parse({ kind: "budget", ...data })

test("un pedido de presupuesto no se confunde con un gasto", () => {
    const result = interpretWithoutModel("Crea un presupuesto de 500 para comida")
    assert.equal(result.intent, "create")
    assert.equal(result.create.amount, 500)
    assert.equal(result.create.categoryName, "comida")
    assert.equal(interpretWithoutModel("Gasté 25 soles en Uber").intent, "register")
})

test("contar un gasto de una cuenta no crea nada", () => {
    assert.equal(parseCreateWithoutModel("Pagué 30 de la cuenta del restaurante"), null)
})

test("sin monto se pregunta en vez de inventar", () => {
    assert.ok("ask" in buildProposal(request({ kind: "budget" }), { today }))
    assert.ok("ask" in buildProposal(request({ kind: "goal", name: "Viaje" }), { today }))
})

test("la meta sin fecha propone un año y lo muestra", () => {
    const { proposal } = buildProposal(request({ kind: "goal", name: "Viaje", amount: 1500 }), { today })
    assert.equal(proposal.draft.date, "2027-11-28")
    assert.ok(proposal.lines.some((line) => line.includes("2027-11-28")))
})

test("un recordatorio necesita una cuenta desde la que pagar", () => {
    const reminder = request({ kind: "reminder", name: "Internet", amount: 89, date: "2026-12-15", repeat: "MONTHLY" })
    assert.ok("ask" in buildProposal(reminder, { today }))
    const { proposal } = buildProposal(reminder, {
        today,
        accountId: "00000000-0000-4000-8000-000000000001",
        accountName: "BCP",
    })
    assert.ok(proposal.lines.some((line) => line.includes("BCP")))
})
