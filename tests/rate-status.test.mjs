import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { rateWarning } from "../lib/finance/rate-status.ts"

const read = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n")
const now = new Date("2026-11-29T00:00:00Z")
const rate = (date) => ({ from_currency: "USD", to_currency: "PEN", effective_date: date })

test("web y app avisan igual", () => {
    assert.equal(read("mobile/src/lib/rate-status.ts"), read("lib/finance/rate-status.ts"))
})

test("avisa tasas viejas o faltantes y calla si no hace falta", () => {
    assert.equal(rateWarning({ base: "PEN", used: ["PEN"], records: [], now }), null)
    assert.match(rateWarning({ base: "PEN", used: ["USD"], records: [rate("2026-01-03T00:00:00Z")], now }), /días/)
    assert.equal(rateWarning({ base: "PEN", used: ["USD"], records: [rate("2026-11-27T00:00:00Z")], now }), null)
    assert.match(rateWarning({ base: "GTQ", used: ["PEN"], records: [rate("2026-11-27T00:00:00Z")], now }), /GTQ/)
})
