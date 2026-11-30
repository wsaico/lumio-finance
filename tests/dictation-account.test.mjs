import { test } from "node:test"
import assert from "node:assert/strict"

const { matchAccountByName } = await import("../lib/ingest/rules.ts")
const { dictatedInstant, resolveDictatedAccount } = await import("../lib/server/assistant-context.ts")
const { interpret } = await import("../lib/ai/assistant.ts")

const accounts = [
    { id: "a1", name: "Yape", bank_name: "BCP", account_type: "DIGITAL", currency_code: "PEN" },
    { id: "a2", name: "BBVA Ahorros", bank_name: "BBVA", account_type: "BANK", currency_code: "PEN" },
    { id: "a3", name: "Efectivo / Principal", bank_name: null, account_type: "CASH", currency_code: "PEN" },
    { id: "a4", name: "Tarjeta Interbank", bank_name: "Interbank", account_type: "CREDIT_CARD", currency_code: "PEN" },
]

test("reconoce la cuenta dictada por su nombre, sin tildes ni mayúsculas", () => {
    assert.equal(matchAccountByName(accounts, "yape")?.id, "a1")
    assert.equal(matchAccountByName(accounts, "YAPE")?.id, "a1")
    assert.equal(matchAccountByName(accounts, "bbva")?.id, "a2")
    assert.equal(matchAccountByName(accounts, "Interbank")?.id, "a4")
    assert.equal(matchAccountByName(accounts, "efectivo")?.id, "a3")
})

test("si no la reconoce o hay dudas, no adivina", () => {
    assert.equal(matchAccountByName(accounts, "Plin"), null)
    assert.equal(matchAccountByName(accounts, ""), null)
    assert.equal(matchAccountByName(accounts, null), null)
    const twoBbva = [...accounts, { id: "a5", name: "BBVA Sueldo", bank_name: "BBVA", account_type: "BANK" }]
    assert.equal(matchAccountByName(twoBbva, "bbva"), null)
    assert.equal(matchAccountByName(twoBbva, "BBVA Sueldo")?.id, "a5")
})

test("resolveDictatedAccount devuelve id y nombre real de la cuenta", () => {
    assert.deepEqual(resolveDictatedAccount(accounts, "yape"), {
        accountId: "a1",
        accountName: "Yape",
        accountCurrency: "PEN",
    })
})

test("ayer a las 4 de la tarde en Lima es 21:00 UTC", () => {
    assert.equal(dictatedInstant("2026-11-29", "16:00", "2026-11-30", "America/Lima"), "2026-11-29T21:00:00.000Z")
})

test("otro día sin hora queda a mediodía; hoy sin hora es ahora", () => {
    assert.equal(dictatedInstant("2026-11-29", null, "2026-11-30", "America/Lima"), "2026-11-29T17:00:00.000Z")
    const now = Date.now()
    const today = new Date(dictatedInstant(null, null, "2026-11-30", "America/Lima")).getTime()
    assert.ok(Math.abs(today - now) < 5000)
})

test("la interpretación conserva la hora y la cuenta dictadas", async () => {
    const model = async () => ({
        model: "fake",
        data: {
            intent: "register",
            transcript: "ayer gasté 85 soles de Jauja a Huancayo desde Yape a las 4 de la tarde",
            expense: {
                type: "EXPENSE",
                amount: 85,
                currency: "PEN",
                description: "Pasaje Jauja - Huancayo",
                categoryName: "Transporte",
                date: "2026-11-29",
                time: "16:00",
                accountName: "Yape",
            },
        },
    })
    const result = await interpret({ text: "x", today: "2026-11-30", categories: ["Transporte"], accounts: ["Yape"] }, model)
    assert.equal(result.expense?.time, "16:00")
    assert.equal(result.expense?.accountName, "Yape")
})

test("una hora mal formada se descarta sin perder el gasto", async () => {
    const model = async () => ({
        model: "fake",
        data: {
            intent: "register",
            transcript: "",
            expense: { type: "EXPENSE", amount: 10, currency: "PEN", description: "Taxi", categoryName: "Otros", date: null, time: "4pm" },
        },
    })
    const result = await interpret({ text: "x", today: "2026-11-30", categories: [] }, model)
    assert.equal(result.expense?.amount, 10)
    assert.equal(result.expense?.time, null)
})
