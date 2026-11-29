import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { SETTINGS, budgetText, goalText, budgetFigure, goalFigure } from "../lib/settings-catalog.ts"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
const money = (n) => `S/ ${n.toFixed(2)}`

test("la copia de la app es idéntica: mismos nombres en web y app", () => {
    assert.equal(read("mobile/src/lib/settings-catalog.ts"), read("lib/settings-catalog.ts"))
})

test("ninguna pantalla de Ajustes escribe a mano los nombres del catálogo", () => {
    const screens = [
        "components/settings/cashew-sections.tsx",
        "mobile/src/components/settings/AppearanceSection.tsx",
        "mobile/src/components/settings/TransactionsSection.tsx",
    ].map(read).join("\n")
    for (const old of ["Color de acento 2027", "Oscuro OLED", "Texto total de presupuestos", "Densidad de lista compacta"]) {
        assert.ok(!screens.includes(old), `sigue escrito a mano: ${old}`)
    }
})

test("presupuesto: lo que queda, lo gastado y cuando te pasas", () => {
    assert.equal(budgetText("remaining", 300, 1000, money), "Quedan S/ 700.00 de S/ 1000.00")
    assert.equal(budgetText("spent", 300, 1000, money), "S/ 300.00 de S/ 1000.00")
    assert.equal(budgetText("remaining", 1200, 1000, money), "Te pasaste por S/ 200.00")
})

test("meta: lo que falta o lo ahorrado; cumplida muestra lo ahorrado", () => {
    assert.equal(goalText("remaining", 250, 1000, money), "Faltan S/ 750.00 de S/ 1000.00")
    assert.equal(goalText("saved", 250, 1000, money), "S/ 250.00 de S/ 1000.00")
    assert.equal(goalText("remaining", 1000, 1000, money), "S/ 1000.00 de S/ 1000.00")
})

test("el valor antiguo 'porcentaje' cae en una opción que existe", () => {
    assert.equal(budgetFigure("percentage"), "remaining")
    assert.equal(goalFigure("percentage"), "remaining")
    for (const key of ["budgetTotalType", "goalTotalType"]) {
        assert.ok(!SETTINGS[key].options.some((o) => o.value === "percentage"))
    }
})
