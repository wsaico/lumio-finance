import { test } from "node:test"
import assert from "node:assert/strict"

const { interpret, summarize } = await import("../lib/ai/assistant.ts")
const { isRateLimited, parseAudio, MAX_MEDIA_BASE64 } = await import("../lib/server/ai-guard.ts")

const base = { today: "2026-11-28", categories: ["Comida"] }
const model = (data) => async () => ({ data, model: "fake" })
const failing = async () => {
    throw new Error("sin modelo")
}

test("valida lo que devuelve el modelo", async () => {
    const result = await interpret(
        { ...base, text: "gasté 20 en pan" },
        model({
            intent: "register",
            expense: { type: "EXPENSE", amount: "20", currency: "XXX", description: "pan", date: "ayer" },
        })
    )
    assert.equal(result.expense.amount, 20)
    assert.equal(result.expense.currency, "PEN")
    assert.equal(result.expense.date, null)
    assert.equal(result.expense.categoryName, "Otros")
})

test("un monto negativo o absurdo no genera borrador", async () => {
    for (const amount of [-5, 0, 1e12]) {
        const result = await interpret(
            { ...base, text: "x" },
            model({ intent: "register", expense: { amount, description: "x" } })
        )
        assert.equal(result.expense, null)
    }
})

test("sin modelo, el texto simple sigue funcionando y el audio falla", async () => {
    const result = await interpret({ ...base, text: "Gasté 34 soles en Starbucks" }, failing)
    assert.equal(result.intent, "register")
    assert.equal(result.expense.amount, 34)
    await assert.rejects(() => interpret({ ...base, audio: { data: "a", mimeType: "audio/webm" } }, failing))
})

test("el resumen filtra, no mezcla monedas y excluye préstamos", () => {
    const rows = [
        { amount: 10, currency_code: "PEN", description: "Pan", categoryName: "Comida" },
        { amount: 5, currency_code: "USD", description: "Pan", categoryName: "Comida" },
        { amount: 4500, currency_code: "PEN", description: "Préstamo", metadata: { mode: "LOAN_LENT" } },
    ]
    const all = summarize(rows, { categoryName: null, vendor: null })
    assert.equal(all.count, 2)
    assert.deepEqual(all.totals, ["S/ 10.00", "USD 5.00"])
    assert.equal(summarize(rows, { categoryName: "comida", vendor: "taxi" }).count, 0)
})

test("límites de las rutas de IA", () => {
    assert.equal(parseAudio({ data: "abc", mimeType: "audio/webm;codecs=opus" }).mimeType, "audio/webm")
    assert.equal(parseAudio({ data: "abc", mimeType: "video/mp4" }), null)
    assert.equal(parseAudio({ data: "a".repeat(MAX_MEDIA_BASE64 + 1), mimeType: "audio/webm" }), null)
    for (let i = 0; i < 20; i++) assert.equal(isRateLimited("u", 1000), false)
    assert.equal(isRateLimited("u", 1000), true)
    assert.equal(isRateLimited("u", 70_000), false)
})
