import { test } from "node:test"
import assert from "node:assert/strict"

const { ingestTransaction } = await import("../lib/services/ingest-service.ts")

/** Doble mínimo del query builder de Supabase, en memoria. */
function fakeSupabase(seed = {}, options = {}) {
    const db = {
        transactions: [],
        accounts: [],
        expense_categories: [],
        income_categories: [],
        ...structuredClone(seed),
    }
    let nextId = 1
    const from = (table) => {
        const filters = []
        let inserted = null
        const rows = () => db[table].filter((row) => filters.every((f) => f(row)))
        const builder = {
            select: () => builder,
            eq(field, value) {
                const [column, key] = field.split("->>")
                filters.push((row) => (key ? row[column]?.[key] : row[column]) === value)
                return builder
            },
            or: () => builder,
            in(field, values) {
                filters.push((row) => values.includes(row[field]))
                return builder
            },
            limit: () => builder,
            insert(row) {
                if (table === "transactions" && options.uniqueViolation) {
                    inserted = { error: { code: "23505" } }
                } else {
                    const stored = { id: `id${nextId++}`, ...row }
                    db[table].push(stored)
                    inserted = { data: stored }
                }
                return builder
            },
            single: async () => (inserted ? { data: inserted.data, error: inserted.error ?? null } : { data: rows()[0] ?? null, error: null }),
            then: (resolve) => resolve({ data: rows(), error: null }),
        }
        return builder
    }
    return { from, db }
}

const account = (id, extra = {}) => ({
    id,
    user_id: "u",
    is_active: true,
    name: id,
    currency_code: "PEN",
    account_type: "BANK",
    ...extra,
})

const email = (extra = {}) => ({
    userId: "u",
    source: "EMAIL",
    externalId: "msg1",
    type: "EXPENSE",
    amount: 34,
    currency: "PEN",
    date: "2026-11-20T10:00:00Z",
    description: "Starbucks",
    category: { name: "Comida" },
    accountHint: { bankId: "bcp" },
    ...extra,
})

test("un correo se registra una sola vez", async () => {
    const supabase = fakeSupabase({ accounts: [account("BCP")] })
    assert.equal((await ingestTransaction(supabase, email())).status, "created")
    assert.equal((await ingestTransaction(supabase, email())).status, "duplicate")
    assert.equal(supabase.db.transactions.length, 1)
    assert.equal(supabase.db.transactions[0].metadata.sourceKey, "email:msg1")
})

test("reconoce lo importado antes de existir sourceKey", async () => {
    const supabase = fakeSupabase({
        accounts: [account("BCP")],
        transactions: [{ id: "old", user_id: "u", metadata: { externalEmailId: "msg1" } }],
    })
    assert.equal((await ingestTransaction(supabase, email())).status, "duplicate")
})

test("la carrera contra el índice único cuenta como duplicado", async () => {
    const supabase = fakeSupabase({ accounts: [account("BCP")] }, { uniqueViolation: true })
    assert.equal((await ingestTransaction(supabase, email())).status, "duplicate")
})

test("no mezcla monedas ni acepta montos inválidos", async () => {
    const supabase = fakeSupabase({ accounts: [account("BCP")] })
    assert.equal((await ingestTransaction(supabase, email({ currency: "USD" }))).status, "needs_review")
    assert.equal((await ingestTransaction(supabase, email({ amount: -5 }))).status, "needs_review")
    assert.equal(supabase.db.transactions.length, 0)
})

test("un pago de tarjeta es transferencia, nunca gasto", async () => {
    const cards = [account("BCP"), account("BCP Visa", { account_type: "CREDIT_CARD", last_four_digits: "1543" })]
    const supabase = fakeSupabase({ accounts: cards })
    const payment = email({ type: "CARD_PAYMENT", accountHint: { bankId: "bcp", cardLastFour: "1543" } })
    assert.equal((await ingestTransaction(supabase, payment)).status, "created")
    assert.equal(supabase.db.transactions[0].transaction_type, "TRANSFER")
    assert.equal(supabase.db.transactions[0].transfer_to_account_id, "BCP Visa")

    const unknown = fakeSupabase({ accounts: [account("BCP")] })
    assert.equal((await ingestTransaction(unknown, payment)).status, "needs_review")
    assert.equal(unknown.db.transactions.length, 0)
})
