import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { nextInstallment, totalsByCurrency, upcomingInstallments, dueLabel } from "../lib/loan-insights.ts"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
const now = new Date(2026, 10, 29)
const loan = (over) => ({
    id: "1", contactName: "Ana", status: "PENDING", outstandingBalance: 200, originalAmount: 300,
    currencyCode: "USD",
    installments: [
        { installmentNumber: 2, dueDate: "2026-12-02", totalAmount: 100, status: "PENDING" },
        { installmentNumber: 1, dueDate: "2026-11-02", totalAmount: 100, status: "PAID" },
    ],
    ...over,
})

test("la copia nativa es idéntica", () => {
    assert.equal(read("mobile/src/lib/loan-insights.ts"), read("lib/loan-insights.ts"))
})

test("la próxima cuota es la primera sin pagar", () => {
    assert.deepEqual(nextInstallment(loan(), now), { number: 2, count: 2, amount: 100, interest: 0, dueDate: "2026-12-02", days: 3 })
    assert.equal(nextInstallment(loan({ status: "COLLECTED" }), now), null)
    assert.equal(nextInstallment(loan({ outstandingBalance: 40 }), now).amount, 40)
    const conInteres = loan({ outstandingBalance: 100, installments: [{ installmentNumber: 1, dueDate: "2026-12-02", totalAmount: 110, interestAmount: 10, status: "PENDING" }] })
    assert.equal(nextInstallment(conInteres, now).amount, 110)
})

test("las monedas no se mezclan y lo urgente va primero", () => {
    const list = [loan(), loan({ id: "2", currencyCode: "PEN", installments: [], dueDate: "2026-11-20" })]
    assert.deepEqual(totalsByCurrency(list), [{ code: "USD", amount: 200 }, { code: "PEN", amount: 200 }])
    assert.equal(upcomingInstallments(list, 4, now)[0].loan.id, "2")
    assert.equal(dueLabel(-9), "Venció hace 9 días")
})
