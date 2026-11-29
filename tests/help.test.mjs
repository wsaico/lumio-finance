import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n")

test("web y app muestran la misma ayuda", () => {
    assert.equal(read("mobile/src/lib/help-content.ts"), read("lib/help-content.ts"))
})
