import { test } from "node:test"
import assert from "node:assert/strict"
import {
    buildSourceKey,
    parseAmount,
    parseQuickExpense,
    pickAccount,
    pickCardPayment,
} from "../lib/ingest/rules.ts"
import { parseNaturalRuleToStructure } from "../lib/server/bank-email-parser.ts"
import { isAuthorizedCronRequest } from "../lib/server/cron-auth.ts"
import { signGoogleOAuthState, verifyGoogleOAuthState } from "../lib/google-oauth-state.ts"

const accounts = [
    { id: "usd", name: "BCP Dólares", currency_code: "USD", account_type: "BANK" },
    { id: "cash", name: "Efectivo", currency_code: "PEN", account_type: "CASH" },
    { id: "bcp", name: "BCP Soles", currency_code: "PEN", account_type: "BANK" },
    { id: "visa", name: "BCP Visa", currency_code: "PEN", account_type: "CREDIT_CARD", last_four_digits: "1543" },
]

test("montos", () => {
    assert.equal(parseAmount("1,500"), 1500)
    assert.equal(parseAmount("1,500.50"), 1500.5)
    assert.equal(parseAmount("34,50"), 34.5)
    assert.equal(parseAmount("abc"), null)
})

test("gasto rápido", () => {
    assert.deepEqual(parseQuickExpense("Gasté 34 soles en Starbucks"), { amount: 34, currency: "PEN", vendor: "Starbucks" })
    assert.deepEqual(parseQuickExpense("gaste 1,500 en alquiler."), { amount: 1500, currency: "PEN", vendor: "alquiler" })
    assert.equal(parseQuickExpense("Pagué $20 en Netflix").currency, "USD")
    assert.equal(parseQuickExpense("25 soles de taxi").amount, 25)
    for (const text of ["gasté en 2025 en comida", "¿cuánto gasté en 2025 en comida?", "tengo 3 hijos en casa"]) {
        assert.equal(parseQuickExpense(text), null, text)
    }
})

test("la cuenta respeta la moneda", () => {
    assert.equal(pickAccount(accounts, { currency: "PEN", bankId: "bcp" }).id, "bcp")
    assert.equal(pickAccount(accounts, { currency: "PEN", cardLastFour: "1543" }).id, "visa")
    assert.equal(pickAccount(accounts, { currency: "EUR" }, { allowFallback: true }), null)
    assert.equal(pickAccount(accounts, { currency: "PEN", bankId: "bbva" }), null)
})

test("pago de tarjeta solo si es inequívoco", () => {
    const pair = pickCardPayment(accounts, { currency: "PEN", bankId: "bcp", cardLastFour: "1543" })
    assert.deepEqual([pair.source.id, pair.card.id], ["bcp", "visa"])
    assert.equal(pickCardPayment(accounts, { currency: "PEN", bankId: "bbva" }), null)
})

test("clave de idempotencia", () => {
    assert.equal(buildSourceKey("EMAIL", "abc"), "email:abc")
    assert.equal(buildSourceKey("CHAT", ""), null)
})

test("reglas de memoria", () => {
    const rule = parseNaturalRuleToStructure("Siempre que gaste en Starbucks, ponlo en Comida y bebidas")
    assert.equal(rule.conditionValue, "Starbucks")
    assert.equal(rule.targetCategoryName, "Comida y bebidas")
    assert.equal(parseNaturalRuleToStructure("cuando pague en Wong ponlo en Mercado").targetCategoryName, "Mercado")
    assert.equal(parseNaturalRuleToStructure("ponlo en orden"), null)
    assert.equal(parseNaturalRuleToStructure("hola"), null)
})

test("cron cerrado sin secreto", () => {
    const request = (auth) => new Request("http://x", auth ? { headers: { authorization: auth } } : {})
    delete process.env.CRON_SECRET
    assert.equal(isAuthorizedCronRequest(request("Bearer undefined")), false)
    process.env.CRON_SECRET = "abc"
    assert.equal(isAuthorizedCronRequest(request("Bearer abc")), true)
    assert.equal(isAuthorizedCronRequest(request()), false)
})

test("state de Google: web sin deep link, móvil con él", () => {
    process.env.GOOGLE_OAUTH_STATE_SECRET = "test-secret"
    assert.equal(verifyGoogleOAuthState(signGoogleOAuthState({ userId: "u" })).redirectUri, undefined)
    const mobile = signGoogleOAuthState({ userId: "u", redirectUri: "lumio://google-drive-callback" })
    assert.equal(verifyGoogleOAuthState(mobile).redirectUri, "lumio://google-drive-callback")
    assert.equal(verifyGoogleOAuthState(mobile + "x"), null)
})
