/** Fails closed: without CRON_SECRET configured, no request is accepted. */
export function isAuthorizedCronRequest(req: Request): boolean {
    const secret = process.env.CRON_SECRET?.trim()
    if (!secret) return false
    return req.headers.get("authorization") === `Bearer ${secret}`
}
