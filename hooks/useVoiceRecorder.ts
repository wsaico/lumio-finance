"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { blobToBase64 } from "@/lib/capture/media"

const MAX_MS = 30_000

export interface RecordedAudio {
    data: string
    mimeType: string
}

/** Graba un audio corto. Funciona en cualquier navegador con MediaRecorder. */
export function useVoiceRecorder(onAudio: (audio: RecordedAudio) => void) {
    const [recording, setRecording] = useState(false)
    const recorderRef = useRef<MediaRecorder | null>(null)
    const timerRef = useRef<number | null>(null)
    const callbackRef = useRef(onAudio)

    useEffect(() => {
        callbackRef.current = onAudio
    })

    const stop = useCallback(() => {
        if (timerRef.current) window.clearTimeout(timerRef.current)
        if (recorderRef.current?.state === "recording") recorderRef.current.stop()
    }, [])

    // Al salir de la pantalla se descarta la grabación en curso
    useEffect(
        () => () => {
            callbackRef.current = () => {}
            stop()
        },
        [stop]
    )

    const start = useCallback(async () => {
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
            toast.info("Tu navegador no permite grabar audio. Escribe el movimiento.")
            return
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
            const recorder = new MediaRecorder(stream)
            const chunks: Blob[] = []
            recorder.ondataavailable = (event) => chunks.push(event.data)
            recorder.onstop = async () => {
                stream.getTracks().forEach((track) => track.stop())
                setRecording(false)
                const blob = new Blob(chunks, { type: recorder.mimeType })
                if (blob.size === 0) return
                callbackRef.current({
                    data: await blobToBase64(blob),
                    mimeType: recorder.mimeType.split(";")[0],
                })
            }
            recorderRef.current = recorder
            recorder.start()
            setRecording(true)
            timerRef.current = window.setTimeout(stop, MAX_MS)
        } catch {
            toast.error("No se pudo usar el micrófono. Revisa los permisos.")
        }
    }, [stop])

    return { recording, toggle: recording ? stop : start }
}
