/** Datos del comprobante: factura, boleta, Yape, Plin... */
export const DOCUMENT_KINDS = [
    { value: "FACTURA", label: "Factura", number: "N° de factura" },
    { value: "BOLETA", label: "Boleta", number: "N° de boleta" },
    { value: "TICKET", label: "Ticket", number: "N° de ticket" },
    { value: "RECIBO", label: "Recibo", number: "N° de recibo" },
    { value: "YAPE", label: "Yape", number: "N° de operación" },
    { value: "PLIN", label: "Plin", number: "N° de operación" },
    { value: "OTRO", label: "Otro", number: "N° de referencia" },
] as const

/** La base solo distingue estos tipos; Yape y Plin quedan en los metadatos. */
const COLUMN_TYPE: Record<string, "INVOICE" | "RECEIPT" | "TICKET"> = {
    FACTURA: "INVOICE",
    BOLETA: "RECEIPT",
    RECIBO: "RECEIPT",
    TICKET: "TICKET",
}

const clean = (value: unknown, max = 80) => {
    const text = typeof value === "string" ? value.trim().slice(0, max) : ""
    return text || null
}

export function documentKind(meta?: Record<string, any> | null): string | null {
    const raw = String(meta?.documentKind || meta?.receiptType || meta?.walletApp || "").toUpperCase()
    return DOCUMENT_KINDS.some((k) => k.value === raw) ? raw : null
}

/** Columnas a partir de lo que mandan el escáner, el chat o el formulario. */
export function documentColumns(meta?: Record<string, any> | null) {
    const columns: Record<string, string | null> = {}
    const kind = documentKind(meta)
    if (kind) columns.document_type = COLUMN_TYPE[kind] || null
    const isWallet = kind === "YAPE" || kind === "PLIN"
    const number = clean(
        meta?.documentNumber ?? (isWallet ? meta?.operationNumber || meta?.receiptNumber : meta?.receiptNumber || meta?.operationNumber)
    )
    if (number || meta?.documentNumber === "") columns.document_number = number
    const supplier = clean(meta?.supplier, 120)
    if (supplier || meta?.supplier === "") columns.supplier = supplier
    return columns
}
