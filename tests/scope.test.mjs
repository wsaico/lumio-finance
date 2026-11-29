import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { businessIds, scopeOfBudget, scopeOfMovement } from "../lib/finance/scope.ts"

const read = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n")

test("web y app separan igual", () => {
    assert.equal(read("mobile/src/lib/scope.ts"), read("lib/finance/scope.ts"))
})

test("lo de la empresa no se mezcla con lo personal", () => {
    const business = businessIds([{ id: "b", profile_scope: "BUSINESS" }, { id: "p", profile_scope: "PERSONAL" }])
    assert.equal(scopeOfMovement({ account_id: "b" }, business), "BUSINESS")
    assert.equal(scopeOfMovement({ account_id: "p" }, business), "PERSONAL")
    assert.equal(scopeOfMovement({ account_id: "p", profile_scope: "BUSINESS" }, business), "BUSINESS")
    assert.equal(scopeOfMovement({ account_id: "p", tags: ["Empresa"] }, business), "BUSINESS")
    assert.equal(scopeOfBudget({ include_tags: ["Empresa", "AUTO_RENEW"] }), "BUSINESS")
    assert.equal(scopeOfBudget({ include_tags: ["Personal"] }), "PERSONAL")
})
