/** Abre una autorización (Google o Microsoft) y resuelve cuando la ventana avisa o se cierra. */
export function openAuthPopup(authUrl: string, successMessage: string): Promise<boolean> {
    return new Promise((resolve) => {
        const popup = window.open(authUrl, "kolqi_oauth", "width=520,height=680")
        if (!popup) return resolve(false)
        const finish = (ok: boolean) => {
            window.removeEventListener("message", onMessage)
            window.clearInterval(timer)
            resolve(ok)
        }
        const onMessage = (event: MessageEvent) => {
            if (event.origin === window.location.origin && event.data === successMessage) {
                finish(true)
            }
        }
        window.addEventListener("message", onMessage)
        const timer = window.setInterval(() => {
            if (popup.closed) finish(false)
        }, 800)
    })
}

export const openGoogleAuthPopup = (authUrl: string) => openAuthPopup(authUrl, "GOOGLE_AUTH_SUCCESS")
export const openOutlookAuthPopup = (authUrl: string) => openAuthPopup(authUrl, "OUTLOOK_AUTH_SUCCESS")
