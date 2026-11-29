import { test } from "node:test"
import assert from "node:assert/strict"

const { resolveSenders, senderMatches } = await import("../lib/server/bank-mail.ts")
const { fetchOutlookBankEmails, OUTLOOK_ID_PREFIX } = await import("../lib/server/outlook-mail.ts")

test("remitentes: dirección exacta o todo el dominio", () => {
    const senders = resolveSenders(["bcp"], ["@mibanco.com.pe", "no es correo", "x OR from:y"])
    assert.ok(senders.includes("notificaciones@notificacionesbcp.com.pe"))
    assert.ok(senders.includes("@mibanco.com.pe"))
    // Nada que permita inyectar operadores de búsqueda
    assert.ok(!senders.some((s) => s.includes(" ")))
    assert.ok(senderMatches("Notificaciones@NotificacionesBCP.com.pe", senders))
    assert.ok(senderMatches("avisos@mibanco.com.pe", senders))
    assert.ok(!senderMatches("promo@tienda.com", senders))
    assert.ok(!senderMatches("notificaciones@notificacionesbcp.com.pe.falso.com", senders))
})

const message = (id, address, subject, content) => ({
    id,
    from: { emailAddress: { name: "Banco", address } },
    subject,
    body: { contentType: "text", content },
    bodyPreview: content.slice(0, 50),
    receivedDateTime: "2026-11-20T10:00:00Z",
})

test("Outlook: lee solo avisos del banco, sigue páginas y no repite lo ya decidido", async () => {
    const calls = []
    const pages = [
        {
            value: [
                message("a1", "notificaciones@notificacionesbcp.com.pe", "Consumo con tarjeta", "Monto: S/ 45.90\nComercio: TAMBO\nTarjeta **** 1543"),
                message("spam", "ofertas@tienda.com", "50% dscto", "Monto: S/ 10.00"),
            ],
            "@odata.nextLink": "https://graph.microsoft.com/v1.0/me/messages?page=2",
        },
        {
            value: [
                message("a2", "notificaciones@notificacionesbcp.com.pe", "Consumo con tarjeta", "Monto: S/ 12.00\nComercio: UBER\nTarjeta **** 1543"),
                message("old", "notificaciones@notificacionesbcp.com.pe", "Consumo con tarjeta", "Monto: S/ 99.00\nComercio: VIEJO"),
            ],
        },
    ]
    const originalFetch = globalThis.fetch
    globalThis.fetch = async (url, init) => {
        calls.push({ url: String(url), auth: init?.headers?.Authorization })
        return new Response(JSON.stringify(pages[calls.length - 1]), { status: 200 })
    }
    try {
        const result = await fetchOutlookBankEmails("token-123", {
            selectedBanks: ["bcp"],
            customSenders: [],
            days: 30,
            maxResults: 10,
            skip: async (ids) => new Set(ids.filter((id) => id.endsWith("old"))),
        })
        assert.equal(calls.length, 2, "sigue la segunda página")
        assert.ok(calls.every((c) => c.auth === "Bearer token-123"))
        assert.ok(calls[0].url.includes("receivedDateTime"))
        assert.deepEqual(result.map((t) => t.externalEmailId), [`${OUTLOOK_ID_PREFIX}a1`, `${OUTLOOK_ID_PREFIX}a2`])
        assert.deepEqual(result.map((t) => t.amount), [45.9, 12])
    } finally {
        globalThis.fetch = originalFetch
    }
})

test("Outlook: si Microsoft falla se avisa, no se inventa nada", async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = async () => new Response("{}", { status: 401 })
    try {
        await assert.rejects(
            fetchOutlookBankEmails("vencido", { selectedBanks: ["bcp"], customSenders: [], days: 2, maxResults: 5 }),
            /401/
        )
    } finally {
        globalThis.fetch = originalFetch
    }
})
