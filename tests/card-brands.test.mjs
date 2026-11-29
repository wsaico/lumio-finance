import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { cardRing, resolveCardColors } from "../lib/card-brands.ts"

const read = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n")

test("web y app pintan las tarjetas igual", () => {
    assert.equal(read("mobile/src/lib/card-brands.ts"), read("lib/card-brands.ts"))
})

test("cada banco o billetera tiene su color", () => {
    const base = (name, color) => resolveCardColors({ name, color }).base
    assert.notEqual(base("Yape"), base("Plin"))
    assert.notEqual(base("BCP Sueldo"), base("Interbank"))
    assert.equal(base("Visa Crédito del Perú"), base("BCP"))
    assert.equal(base("Mi tarjeta", "#10B981"), "#10b981")
    assert.equal(base("Mi tarjeta", "#7C3AED"), base("BCP"))
})

test("el anillo mide uso en crédito y parte del total en las demás", () => {
    const cash = { accountType: "CASH", currencyCode: "PEN", currentBalance: 250 }
    const bank = { accountType: "BANK", currencyCode: "PEN", currentBalance: 750 }
    const usd = { accountType: "BANK", currencyCode: "USD", currentBalance: 999 }
    const card = { accountType: "CREDIT_CARD", currencyCode: "PEN", creditLimit: 5000, usedBalance: -198 }
    const all = [cash, bank, usd, card]
    assert.deepEqual(cardRing(cash, all), { percent: 25, label: "del total" })
    assert.deepEqual(cardRing(card, all), { percent: 4, label: "usado" })
    assert.equal(cardRing({ ...card, creditLimit: 0 }, all), null)
})

test("el color elegido a mano manda y uno claro se oscurece", () => {
    assert.equal(resolveCardColors({ name: "Yape", color: "#1e50c8" }).base, "#1e50c8")
    assert.notEqual(resolveCardColors({ name: "Mi banco", color: "#fdda24" }).base, "#fdda24")
})

test("web y app ofrecen el mismo catálogo de bancos", () => {
    assert.equal(read("mobile/src/lib/banks.ts"), read("lib/banks.ts"))
})
