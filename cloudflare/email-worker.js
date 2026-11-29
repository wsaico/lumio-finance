// Worker de Cloudflare Email Routing para Kolqi.
// Recibe cada correo enviado a <alias>@in.kolqi.app y lo pasa tal cual a Kolqi.
// Se pega en Cloudflare › Workers › kolqi-email (editor) y se enlaza en Email Routing como "Enviar a un Worker".
// Variables del Worker:
//   KOLQI_INBOUND_URL     https://kolqi.app/api/email-inbound
//   INBOUND_EMAIL_SECRET  (secreto; el mismo valor que en Vercel)

export default {
  async email(message, env) {
    const raw = await new Response(message.raw).arrayBuffer()
    const res = await fetch(env.KOLQI_INBOUND_URL, {
      method: "POST",
      headers: {
        "content-type": "message/rfc822",
        "x-kolqi-to": message.to,
        "x-kolqi-inbound-secret": env.INBOUND_EMAIL_SECRET,
      },
      body: raw,
    })
    // Si Kolqi falla, el correo rebota en vez de perderse en silencio
    if (res.status >= 500) message.setReject(`Kolqi no disponible (${res.status})`)
  },
}
