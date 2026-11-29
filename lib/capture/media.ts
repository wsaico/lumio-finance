/** Utilidades de navegador para dictado y fotos. */

/** Foto elegida en la barra de captura, a la espera de la pantalla de registro. */
export const PENDING_SCAN_KEY = "kolqi:pending-scan"

export function blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(",")[1] || "")
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob)
    })
}

/** Tipos que el escáner sabe leer. */
export const RECEIPT_ACCEPT = "image/*,application/pdf"
const MAX_PDF_BYTES = 2_900_000

/** Foto o PDF listos para enviar. */
export async function receiptToDataUrl(file: File): Promise<string> {
    if (file.type !== "application/pdf") return imageToDataUrl(file)
    if (file.size > MAX_PDF_BYTES) throw new Error("El PDF pesa demasiado (máximo 3 MB)")
    return `data:application/pdf;base64,${await blobToBase64(file)}`
}

/** Reduce la foto antes de enviarla: el servidor limita el tamaño. */
export async function imageToDataUrl(file: File, maxSide = 1600): Promise<string> {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    return canvas.toDataURL("image/jpeg", 0.8)
}
