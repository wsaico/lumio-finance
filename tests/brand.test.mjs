import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { BRAND_BLUE, BRAND_ORANGE, BRAND_ORANGE_UI, BRAND_TINTS, resolveBrand } from "../lib/brand.ts"

const read = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n")

test("web y app comparten los colores de marca", () => {
    assert.equal(read("mobile/src/lib/brand.ts"), read("lib/brand.ts"))
})

test("la hoja de estilos usa los mismos valores que la marca", () => {
    const css = read("app/globals.css").toUpperCase()
    const pairs = { "--BRAND": BRAND_BLUE, "--BRAND-ORANGE": BRAND_ORANGE, "--HIGHLIGHT": BRAND_ORANGE_UI }
    for (const [name, color] of Object.entries(BRAND_TINTS)) pairs[`--TINT-${name.toUpperCase()}`] = color
    for (const [token, color] of Object.entries(pairs)) assert.ok(css.includes(`${token}: ${color}`), token)
})

test("los colores antiguos pasan al azul y una elección distinta se respeta", () => {
    for (const old of ["#7C3AED", "#002A8D", null]) assert.equal(resolveBrand(old), BRAND_BLUE)
    assert.equal(resolveBrand("#10B981"), "#10B981")
})
