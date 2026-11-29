import { test } from "node:test"
import assert from "node:assert/strict"

const { aliasFrom, dkimVerified, emailOf, gmailConfirmation, newAlias } = await import("../lib/server/inbound-mail.ts")

test("dirección secreta: solo nuestro dominio y alias válidos", () => {
    const alias = newAlias()
    assert.match(alias, /^[a-z0-9]{12}$/)
    assert.equal(aliasFrom(`Kolqi <${alias}@in.kolqi.app>`), alias)
    assert.equal(aliasFrom(`${alias}+bcp@in.kolqi.app`), alias)
    assert.equal(aliasFrom(`${alias}@otro.com`), null)
    assert.equal(aliasFrom("corto@in.kolqi.app"), null)
    assert.equal(emailOf("BCP <Notificaciones@NotificacionesBCP.com.pe>"), "notificaciones@notificacionesbcp.com.pe")
})

test("reconoce el código de confirmación de reenvío de Gmail", () => {
    const c = gmailConfirmation(
        "Equipo de Gmail <forwarding-noreply@google.com>",
        "(#123456789) Confirmación de reenvío de Gmail",
        "Para permitir el reenvío haz clic: https://mail-settings.google.com/mail/vf-abc123-XYZ\nCódigo: 123456789"
    )
    assert.equal(c.code, "123456789")
    assert.equal(c.url, "https://mail-settings.google.com/mail/vf-abc123-XYZ")
    assert.equal(gmailConfirmation("alguien@falso.com", "(#123456789) Confirmación", ""), null)
})

test("firma del banco: válida solo si DKIM pasa para su dominio", () => {
    const from = "BCP <notificaciones@notificacionesbcp.com.pe>"
    const ok = [["ARC-Authentication-Results", "i=1; mx.google.com; dkim=pass header.i=@notificacionesbcp.com.pe header.s=s1; spf=pass"]]
    const otherDomain = [["Authentication-Results", "mx.google.com; dkim=pass header.d=falso.com"]]
    const failed = [["Authentication-Results", "mx.google.com; dkim=fail header.d=notificacionesbcp.com.pe"]]
    assert.equal(dkimVerified(ok, from), true)
    assert.equal(dkimVerified(otherDomain, from), false)
    assert.equal(dkimVerified(failed, from), false)
    assert.equal(dkimVerified([], from), false)
})
