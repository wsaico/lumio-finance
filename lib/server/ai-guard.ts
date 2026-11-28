/** Límites de las rutas de IA. El contador es por instancia: los límites por plan van en la Fase 5. */
export const MAX_MEDIA_BASE64 = 4_000_000
const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 20
const hits = new Map<string, number[]>()

export function isRateLimited(userId: string, now = Date.now()): boolean {
    const recent = (hits.get(userId) || []).filter((t) => now - t < WINDOW_MS)
    if (recent.length >= MAX_PER_WINDOW) return true
    recent.push(now)
    hits.set(userId, recent)
    return false
}

const AUDIO_TYPES = ["audio/webm", "audio/mp4", "audio/m4a", "audio/mpeg", "audio/ogg", "audio/wav", "audio/aac"]

export function parseAudio(audio: any): { data: string; mimeType: string } | null {
    const mimeType = String(audio?.mimeType || "").split(";")[0].toLowerCase()
    const data = String(audio?.data || "")
    if (!AUDIO_TYPES.includes(mimeType) || !data || data.length > MAX_MEDIA_BASE64) return null
    return { data, mimeType: mimeType === "audio/m4a" ? "audio/mp4" : mimeType }
}
