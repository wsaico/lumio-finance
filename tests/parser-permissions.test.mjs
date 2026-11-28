import { test } from "node:test"
import assert from "node:assert/strict"

const { parseBankEmailDeterministic, applyMemoryRulesToExtractedTx } = await import(
    "../lib/server/bank-email-parser.ts"
)
const { resolveEntitlements, PRIMARY_ADMIN_EMAIL } = await import("../lib/entitlements.ts")

const parse = (from, subject, bodyText) =>
    parseBankEmailDeterministic({ messageId: "m", from, subject, bodyText, dateIso: "2026-11-20T10:00:00Z" })

// Textos sintéticos: faltan correos reales anonimizados (Fase 3)
test("consumo con tarjeta", () => {
    const tx = parse(
        "notificaciones@notificacionesbcp.com.pe",
        "Consumo con tarjeta",
        "Monto: S/ 1,234.50\nComercio: STARBUCKS\nTarjeta **** 1543"
    )
    assert.equal(tx.bankId, "bcp")
    assert.equal(tx.amount, 1234.5)
    assert.equal(tx.currencyCode, "PEN")
    assert.equal(tx.cardLastFour, "1543")
    assert.equal(tx.transactionType, "EXPENSE")
})

test("dólares, pago de tarjeta y correo sin monto", () => {
    assert.equal(parse("alertas@bbva.com.pe", "Compra", "US$ 20.00").currencyCode, "USD")
    assert.equal(
        parse("avisos@interbank.com.pe", "Pago de tarjeta", "S/ 300.00").transactionType,
        "CARD_PAYMENT"
    )
    assert.equal(parse("alertas@bbva.com.pe", "Novedades", "Conoce tu nueva app"), null)
})

test("una regla de memoria reclasifica", () => {
    const tx = parse("alertas@bbva.com.pe", "Compra", "S/ 20.00\nComercio: UBER TRIP")
    const result = applyMemoryRulesToExtractedTx(tx, [
        {
            id: "r",
            conditionField: "VENDOR",
            conditionValue: "uber",
            targetCategoryName: "Viajes",
            targetProfile: "BUSINESS",
            autoApply: false,
            isActive: true,
        },
    ])
    assert.equal(result.suggestedCategoryName, "Viajes")
    assert.equal(result.profileScope, "BUSINESS")
    assert.equal(result.autoApprovedByRule, false)
})

const old = "2020-01-01T00:00:00Z"

test("permisos: gratis, prueba, suscripción y administrador", () => {
    const free = resolveEntitlements({ email: "a@b.com", userCreatedAt: old, profile: { plan_tier: "FREE" } })
    assert.equal(free.isPremium, false)
    assert.equal(free.isAdmin, false)

    const trial = resolveEntitlements({ email: "a@b.com", userCreatedAt: new Date().toISOString() })
    assert.equal(trial.isTrial, true)

    const expired = resolveEntitlements({
        email: "a@b.com",
        userCreatedAt: old,
        subscription: { plan_code: "PREMIUM_MONTHLY", status: "ACTIVE", expires_at: old },
    })
    assert.equal(expired.isPremium, false)

    assert.equal(resolveEntitlements({ email: PRIMARY_ADMIN_EMAIL, userCreatedAt: old }).isAdmin, true)
})
