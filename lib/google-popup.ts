/** Abre la autorización de Google y resuelve cuando la ventana avisa o se cierra. */
export function openGoogleAuthPopup(authUrl: string): Promise<boolean> {
    return new Promise((resolve) => {
        const popup = window.open(authUrl, "lumio_google_oauth", "width=520,height=640")
        if (!popup) return resolve(false)
        const finish = (ok: boolean) => {
            window.removeEventListener("message", onMessage)
            window.clearInterval(timer)
            resolve(ok)
        }
        const onMessage = (event: MessageEvent) => {
            if (event.origin === window.location.origin && event.data === "GOOGLE_AUTH_SUCCESS") {
                finish(true)
            }
        }
        window.addEventListener("message", onMessage)
        const timer = window.setInterval(() => {
            if (popup.closed) finish(false)
        }, 800)
    })
}
