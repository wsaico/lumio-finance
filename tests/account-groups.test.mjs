import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { groupAccounts, groupOf } from "../lib/account-groups.ts"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

test("la copia nativa es idéntica", () => {
    assert.equal(read("mobile/src/lib/account-groups.ts"), read("lib/account-groups.ts"))
})

test("Yape va con el BCP aunque se llame solo Yape", () => {
    assert.equal(groupOf({ id: "1", name: "Yape", accountType: "DIGITAL", bankName: "yape" }).name, "BCP")
    assert.equal(groupOf({ id: "2", name: "Mi Yape", accountType: "DIGITAL" }).key, "other")
    assert.equal(groupOf({ id: "3", name: "Yape", accountType: "DIGITAL" }).name, "BCP")
    assert.equal(groupOf({ id: "4", name: "Tunki", accountType: "DIGITAL", bankName: "Tunki" }).name, "Interbank")
    assert.equal(groupOf({ id: "5", name: "Caja", accountType: "CASH" }).name, "Efectivo")
})

test("no mezcla monedas ni deuda con saldo", () => {
    const groups = groupAccounts([
        { id: "1", name: "Ahorros", accountType: "BANK", bankName: "BCP", currencyCode: "PEN", currentBalance: 1000 },
        { id: "2", name: "Yape", accountType: "DIGITAL", bankName: "yape", currencyCode: "PEN", currentBalance: 50 },
        { id: "3", name: "Dólares", accountType: "BANK", bankName: "bcp", currencyCode: "USD", currentBalance: 200 },
        { id: "4", name: "Visa", accountType: "CREDIT_CARD", bankName: "BCP", currencyCode: "PEN", usedBalance: 300 },
        { id: "5", name: "Otra", accountType: "BANK", currencyCode: "PEN", currentBalance: 10 },
    ])
    assert.equal(groups[0].name, "BCP")
    assert.equal(groups[0].accounts.length, 4)
    assert.deepEqual(groups[0].available, [{ code: "PEN", amount: 1050 }, { code: "USD", amount: 200 }])
    assert.deepEqual(groups[0].owed, [{ code: "PEN", amount: 300 }])
    assert.equal(groups.at(-1).key, "other")
})
