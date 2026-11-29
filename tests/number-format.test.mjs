import test from "node:test"
import assert from "node:assert/strict"
import { formatMoneyValue } from "../mobile/src/lib/format.ts"
import { NUMBER_FORMATS } from "../lib/currencies.ts"

test("la app separa miles en los dos formatos", () => {
    assert.equal(formatMoneyValue(1234.56, "PEN", "1,234.56"), "S/. 1,234.56")
    assert.equal(formatMoneyValue(1234.56, "PEN", "1.234,56"), "S/. 1.234,56")
    assert.equal(formatMoneyValue(-1234567.8, "USD", "1.234,56"), "-$ 1.234.567,80")
})

test("la web usa un idioma que separa miles desde 4 cifras", () => {
    for (const f of NUMBER_FORMATS) {
        const text = new Intl.NumberFormat(f.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(1234.56)
        assert.equal(text, f.label)
    }
})
