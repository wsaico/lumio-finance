import { GoogleGenerativeAI } from "@google/generative-ai"

export interface BankSenderDefinition {
    id: string
    name: string
    shortName: string
    color: string
    type: "BANK" | "DIGITAL"
    senders: string[]
    keywords: string[]
}

export const PERU_BANK_EMAIL_CATALOG: BankSenderDefinition[] = [
    {
        id: "bcp",
        name: "Banco de Crédito del Perú",
        shortName: "BCP",
        color: "#002A8D",
        type: "BANK",
        senders: [
            "notificaciones@notificacionesbcp.com.pe",
            "bcp@notificacionesbcp.com.pe",
            "servicioalcliente@bcp.com.pe",
        ],
        keywords: ["BCP", "Banco de Crédito", "Consumo con tarjeta", "Transferencia BCP"],
    },
    {
        id: "interbank",
        name: "Interbank",
        shortName: "Interbank",
        color: "#009B3A",
        type: "BANK",
        senders: [
            "notificaciones@interbank.com.pe",
            "servicioalcliente@interbank.com.pe",
            "avisos@interbank.com.pe",
        ],
        keywords: ["Interbank", "Constancia de", "Plin", "Consumo Tarjeta"],
    },
    {
        id: "bbva",
        name: "BBVA Perú",
        shortName: "BBVA",
        color: "#072146",
        type: "BANK",
        senders: [
            "bbva@bbvanet.com.pe",
            "procesos@bbva.com.pe",
            "alertas@bbva.com.pe",
        ],
        keywords: ["BBVA", "Operación exitosa", "Compra con tarjeta"],
    },
    {
        id: "scotiabank",
        name: "Scotiabank Perú",
        shortName: "Scotiabank",
        color: "#EC111A",
        type: "BANK",
        senders: [
            "scotiabank@scotiabank.com.pe",
            "alertas@scotiabank.com.pe",
            "avisos@scotiabank.com.pe",
        ],
        keywords: ["Scotiabank", "Aviso de consumo", "Transferencia"],
    },
    {
        id: "yape",
        name: "Yape",
        shortName: "Yape",
        color: "#742384",
        type: "DIGITAL",
        senders: [
            "notificaciones@yape.com.pe",
            "notificaciones@notificacionesbcp.com.pe",
        ],
        keywords: ["Yape", "Yapeaste", "Te yapearon", "Pago con Yape"],
    },
    {
        id: "plin",
        name: "Plin",
        shortName: "Plin",
        color: "#00A99D",
        type: "DIGITAL",
        senders: [
            "notificaciones@interbank.com.pe",
            "bbva@bbvanet.com.pe",
            "scotiabank@scotiabank.com.pe",
        ],
        keywords: ["Plin", "Plineaste", "Envío a", "Transferencia Plin"],
    },
    {
        id: "falabella",
        name: "Banco Falabella",
        shortName: "Falabella",
        color: "#2E8B57",
        type: "BANK",
        senders: ["notificaciones@bancofalabella.com.pe", "cmr@bancofalabella.com.pe"],
        keywords: ["CMR", "Banco Falabella", "Compra con tu CMR"],
    },
    {
        id: "banbif",
        name: "BanBif",
        shortName: "BanBif",
        color: "#007791",
        type: "BANK",
        senders: ["notificaciones@banbif.com.pe", "banca@banbif.com.pe"],
        keywords: ["BanBif", "Operación realizada"],
    },
]

export interface MemoryRuleRecord {
    id: string
    naturalPhrase: string
    conditionField:
        | "VENDOR"
        | "CARD_DIGITS"
        | "KEYWORD"
        | "CATEGORY"
        | "TX_TYPE"
        | "AMOUNT_GT"
        | "AMOUNT_LT"
    conditionOperator: "CONTAINS" | "EQUALS" | "GT" | "LT"
    conditionValue: string
    targetCategoryId?: string | null
    targetCategoryName: string
    targetProfile: "UNDEFINED" | "PERSONAL" | "BUSINESS"
    autoApply: boolean
    isActive: boolean
}

export interface ExtractedBankEmailTx {
    id: string
    externalEmailId: string
    bankId: string
    bankName: string
    vendor: string
    description: string
    amount: number
    currencyCode: "PEN" | "USD"
    transactionType: "EXPENSE" | "INCOME" | "CARD_PAYMENT"
    cardLastFour: string | null
    sourceLabel: string
    suggestedCategoryName: string
    suggestedCategoryColor: string
    suggestedCategoryIcon: string
    profileScope: "PERSONAL" | "BUSINESS"
    transactionDate: string
    autoApprovedByRule?: boolean
    matchedRuleId?: string | null
}

const CATEGORY_PRESETS: Record<
    string,
    { name: string; color: string; icon: string; keywords: string[] }
> = {
    APOYO: {
        name: "Apoyo a terceros",
        color: "#F43F5E",
        icon: "heart-handshake",
        keywords: ["plin", "yape", "transferencia", "envio", "enviaste", "apoyo"],
    },
    COMIDA: {
        name: "Comida y bebidas",
        color: "#F97316",
        icon: "utensils",
        keywords: [
            "starbucks",
            "starbuk",
            "bembos",
            "kfc",
            "mcdonald",
            "restaurante",
            "cafe",
            "pardos",
            "pizza",
            "chifa",
            "polleria",
        ],
    },
    DELIVERY: {
        name: "Delivery",
        color: "#F59E0B",
        icon: "shopping-bag",
        keywords: ["rappi", "pedidosya", "didifood"],
    },
    ENTRETENIMIENTO: {
        name: "Salidas y entretenimiento",
        color: "#8B5CF6",
        icon: "film",
        keywords: [
            "cineplanet",
            "cinemark",
            "netflix",
            "spotify",
            "disney",
            "youtube",
            "prime",
            "steam",
            "playstation",
            "concierto",
            "joinnus",
        ],
    },
    TRANSPORTE: {
        name: "Auto y movilidad",
        color: "#0EA5E9",
        icon: "car",
        keywords: ["uber", "cabify", "indrive", "didi", "primax", "repsol", "petroperu", "peaje"],
    },
    SUPERMERCADO: {
        name: "Supermercado",
        color: "#10B981",
        icon: "shopping-cart",
        keywords: ["wong", "metro", "plaza vea", "tottus", "vivanda", "mass", "tambo", "oxxo"],
    },
    SERVICIOS: {
        name: "Servicios y facturas",
        color: "#6366F1",
        icon: "zap",
        keywords: ["enel", "luz del sur", "sedapal", "movistar", "claro", "entel", "bitel", "calidda"],
    },
    COMPRAS: {
        name: "Compras personales",
        color: "#EC4899",
        icon: "shopping-bag",
        keywords: ["falabella", "ripley", "oechsle", "zara", "h&m", "amazon", "mercadolibre", "aliexpress"],
    },
}

export function inferCategoryFromText(vendor: string, rawText: string) {
    const combined = `${vendor} ${rawText}`.toLowerCase()
    for (const preset of Object.values(CATEGORY_PRESETS)) {
        if (preset.keywords.some((kw) => combined.includes(kw))) {
            return preset
        }
    }
    return CATEGORY_PRESETS.APOYO
}

export function applyMemoryRulesToExtractedTx(
    tx: ExtractedBankEmailTx,
    rules: MemoryRuleRecord[]
): ExtractedBankEmailTx {
    for (const rule of rules) {
        if (!rule.isActive) continue
        const val = rule.conditionValue.trim().toLowerCase()
        if (!val) continue

        let matched = false
        switch (rule.conditionField) {
            case "VENDOR":
                matched = tx.vendor.toLowerCase().includes(val)
                break
            case "CARD_DIGITS":
                matched = Boolean(
                    tx.cardLastFour && tx.cardLastFour.replace(/\D/g, "") === val.replace(/\D/g, "")
                )
                break
            case "KEYWORD":
                matched =
                    tx.description.toLowerCase().includes(val) ||
                    tx.vendor.toLowerCase().includes(val)
                break
            case "CATEGORY":
                matched = tx.suggestedCategoryName.toLowerCase().includes(val)
                break
            case "TX_TYPE":
                matched = tx.transactionType.toLowerCase() === val
                break
            case "AMOUNT_GT":
                matched = tx.amount > (parseFloat(val) || 0)
                break
            case "AMOUNT_LT":
                matched = tx.amount < (parseFloat(val) || 0)
                break
        }

        if (matched) {
            const matchedPreset = Object.values(CATEGORY_PRESETS).find(
                (p) => p.name.toLowerCase() === rule.targetCategoryName.toLowerCase()
            )
            return {
                ...tx,
                suggestedCategoryName: rule.targetCategoryName || tx.suggestedCategoryName,
                suggestedCategoryColor: matchedPreset?.color || tx.suggestedCategoryColor,
                suggestedCategoryIcon: matchedPreset?.icon || tx.suggestedCategoryIcon,
                profileScope:
                    rule.targetProfile === "BUSINESS"
                        ? "BUSINESS"
                        : rule.targetProfile === "PERSONAL"
                          ? "PERSONAL"
                          : tx.profileScope,
                autoApprovedByRule: rule.autoApply,
                matchedRuleId: rule.id,
            }
        }
    }
    return tx
}

export function parseBankEmailDeterministic(params: {
    messageId: string
    from: string
    subject: string
    bodyText: string
    dateIso: string
}): ExtractedBankEmailTx | null {
    const { messageId, from, subject, bodyText, dateIso } = params
    const fullText = `${subject}\n${bodyText}`

    // Identify bank
    const lowerFrom = from.toLowerCase()
    const lowerFull = fullText.toLowerCase()
    let bank =
        PERU_BANK_EMAIL_CATALOG.find((b) =>
            b.senders.some((s) => lowerFrom.includes(s.toLowerCase()))
        ) ||
        PERU_BANK_EMAIL_CATALOG.find((b) =>
            b.keywords.some((k) => lowerFull.includes(k.toLowerCase()))
        )

    if (!bank) {
        return null
    }

    // Override to Plin / Yape if explicitly mentioned
    if (lowerFull.includes("plin") || lowerFull.includes("plineo") || lowerFull.includes("plineaste")) {
        bank = PERU_BANK_EMAIL_CATALOG.find((b) => b.id === "plin") || bank
    } else if (lowerFull.includes("yape") || lowerFull.includes("yapeaste")) {
        bank = PERU_BANK_EMAIL_CATALOG.find((b) => b.id === "yape") || bank
    }

    // Extract amount and currency
    const amountMatch = fullText.match(
        /(?:S\/\.?|PEN|US\$|USD|\$)\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i
    )
    if (!amountMatch) return null

    const rawAmount = parseFloat(amountMatch[1].replace(/,/g, ""))
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) return null

    const isUsd = /(?:US\$|USD|\$)/i.test(amountMatch[0]) && !/S\//i.test(amountMatch[0])
    const currencyCode: "PEN" | "USD" = isUsd ? "USD" : "PEN"

    // Extract last 4 digits of card
    const cardMatch = fullText.match(/(?:\*{2,4}|•{2,4}|terminada en|tarjeta)\s*([0-9]{4})/i)
    const cardLastFour = cardMatch ? cardMatch[1] : null

    // Extract vendor / recipient
    let vendor = "Comercio detectado"
    const vendorPatterns = [
        /(?:Comercio|Establecimiento|Empresa|Destinatario|Enviado a|Pagaste a|A favor de|Beneficiario)\s*[:\-]\s*([^\n\r<]{2,45})/i,
        /(?:en|a)\s+([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ0-9\s\.\*]{2,35})(?:\s+por\s+S\/|\s+el\s+\d)/i,
    ]
    for (const pat of vendorPatterns) {
        const m = fullText.match(pat)
        if (m && m[1]) {
            vendor = m[1].trim().replace(/\s+/g, " ")
            break
        }
    }

    const isCardPayment =
        /pago de tarjeta/i.test(fullText) || /abono a tu tarjeta/i.test(fullText)
    const isIncome =
        !isCardPayment &&
        (/te yapearon|te plinearon|abono recibido|recibiste una transferencia|crédito disponible/i.test(
            fullText
        ))

    const transactionType: "EXPENSE" | "INCOME" | "CARD_PAYMENT" = isCardPayment
        ? "CARD_PAYMENT"
        : isIncome
          ? "INCOME"
          : "EXPENSE"

    const cat = inferCategoryFromText(vendor, fullText)
    const sourceLabel = cardLastFour
        ? `${bank.shortName} ••${cardLastFour}`
        : bank.shortName

    return {
        id: `email_${messageId}`,
        externalEmailId: messageId,
        bankId: bank.id,
        bankName: bank.name,
        vendor,
        description:
            bank.id === "plin"
                ? `Plin - Plineo a ${vendor}`
                : bank.id === "yape"
                  ? `Yape - ${vendor}`
                  : `Pago a ${vendor}`,
        amount: rawAmount,
        currencyCode,
        transactionType,
        cardLastFour,
        sourceLabel,
        suggestedCategoryName: cat.name,
        suggestedCategoryColor: cat.color,
        suggestedCategoryIcon: cat.icon,
        profileScope: "PERSONAL",
        transactionDate: dateIso,
    }
}

/**
 * Gemini AI fallback for bank emails whose HTML/text layout didn't match deterministic regexes.
 */
export async function parseBankEmailWithGemini(params: {
    messageId: string
    from: string
    subject: string
    bodyText: string
    dateIso: string
}): Promise<ExtractedBankEmailTx | null> {
    const apiKey = process.env.GEMINI_API_KEY?.trim()
    if (!apiKey) return null

    try {
        const genAI = new GoogleGenerativeAI(apiKey)
        const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" })
        const prompt = `Analiza este correo de notificación bancaria de Perú/LATAM. Si NO es un movimiento financiero real (es publicidad, OTP, estado de cuenta o promoción), responde estrictamente {"isTransaction": false}.
Si SÍ es una transacción real, responde estrictamente este JSON sin texto extra:
{
  "isTransaction": true,
  "bankId": "bcp" | "interbank" | "bbva" | "scotiabank" | "yape" | "plin" | "falabella" | "banbif" | "other",
  "bankName": string,
  "vendor": string,
  "description": string,
  "amount": number,
  "currencyCode": "PEN" | "USD",
  "transactionType": "EXPENSE" | "INCOME" | "CARD_PAYMENT",
  "cardLastFour": string | null
}

Remitente: ${params.from}
Asunto: ${params.subject}
Contenido: ${params.bodyText.slice(0, 1800)}`

        const result = await model.generateContent(prompt)
        const raw = (await result.response).text()
        const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim()
        const parsed = JSON.parse(cleaned)
        if (!parsed?.isTransaction || !Number(parsed?.amount) || Number(parsed.amount) <= 0) {
            return null
        }

        const cat = inferCategoryFromText(parsed.vendor || "", `${params.subject} ${params.bodyText}`)
        const shortBank =
            PERU_BANK_EMAIL_CATALOG.find((b) => b.id === parsed.bankId)?.shortName ||
            parsed.bankName ||
            "Banco"

        return {
            id: `email_${params.messageId}`,
            externalEmailId: params.messageId,
            bankId: parsed.bankId || "other",
            bankName: parsed.bankName || shortBank,
            vendor: String(parsed.vendor || "Comercio").trim(),
            description: String(parsed.description || `Pago a ${parsed.vendor || "Comercio"}`).trim(),
            amount: Math.round(Number(parsed.amount) * 100) / 100,
            currencyCode: parsed.currencyCode === "USD" ? "USD" : "PEN",
            transactionType:
                parsed.transactionType === "INCOME"
                    ? "INCOME"
                    : parsed.transactionType === "CARD_PAYMENT"
                      ? "CARD_PAYMENT"
                      : "EXPENSE",
            cardLastFour: parsed.cardLastFour ? String(parsed.cardLastFour).slice(-4) : null,
            sourceLabel: parsed.cardLastFour ? `${shortBank} ••${String(parsed.cardLastFour).slice(-4)}` : shortBank,
            suggestedCategoryName: cat.name,
            suggestedCategoryColor: cat.color,
            suggestedCategoryIcon: cat.icon,
            profileScope: "PERSONAL",
            transactionDate: params.dateIso,
        }
    } catch {
        return null
    }
}

export function parseNaturalRuleToStructure(phrase: string): Omit<
    MemoryRuleRecord,
    "id" | "isActive"
> {
    const clean = phrase.trim()
    const lower = clean.toLowerCase()

    let conditionField: MemoryRuleRecord["conditionField"] = "VENDOR"
    let conditionOperator: MemoryRuleRecord["conditionOperator"] = "CONTAINS"
    let conditionValue = "Uber"

    const cardDigitsMatch = clean.match(/(?:tarjeta|terminada en|\•\•|\*\*)\s*(\d{4})/i)
    const amountGtMatch = clean.match(/(?:mayor a|más de|supera)\s*(?:s\/\.?\s*)?(\d+(?:\.\d+)?)/i)
    const amountLtMatch = clean.match(/(?:menor a|menos de)\s*(?:s\/\.?\s*)?(\d+(?:\.\d+)?)/i)

    if (cardDigitsMatch) {
        conditionField = "CARD_DIGITS"
        conditionOperator = "EQUALS"
        conditionValue = cardDigitsMatch[1]
    } else if (amountGtMatch) {
        conditionField = "AMOUNT_GT"
        conditionOperator = "GT"
        conditionValue = amountGtMatch[1]
    } else if (amountLtMatch) {
        conditionField = "AMOUNT_LT"
        conditionOperator = "LT"
        conditionValue = amountLtMatch[1]
    } else {
        const vendorMatch = clean.match(
            /(?:gaste en|pague en|pague a|compre en|comercio|en)\s+([a-zA-Z0-9ÁÉÍÓÚÑáéíóúñ\s]{2,30}?)(?:,|\s+ponlo|\s+categor|\s+clasif|\s+va\s+a|\s+→|$)/i
        )
        if (vendorMatch && vendorMatch[1]) {
            conditionValue = vendorMatch[1].trim()
        } else {
            const words = clean.split(/\s+/).filter((w) => w.length > 2)
            conditionValue = words[0] || "Comercio"
        }
    }

    let targetCategoryName = "Auto y movilidad"
    for (const preset of Object.values(CATEGORY_PRESETS)) {
        if (
            lower.includes(preset.name.toLowerCase()) ||
            preset.keywords.some((kw) => lower.includes(kw))
        ) {
            targetCategoryName = preset.name
            break
        }
    }

    if (lower.includes("comida") || lower.includes("restaurante") || lower.includes("starbucks")) {
        targetCategoryName = "Comida y bebidas"
    } else if (lower.includes("transporte") || lower.includes("movilidad") || lower.includes("uber")) {
        targetCategoryName = "Auto y movilidad"
    } else if (lower.includes("entretenimiento") || lower.includes("salida") || lower.includes("cine")) {
        targetCategoryName = "Salidas y entretenimiento"
    } else if (lower.includes("delivery") || lower.includes("rappi")) {
        targetCategoryName = "Delivery"
    } else if (lower.includes("supermercado")) {
        targetCategoryName = "Supermercado"
    } else if (lower.includes("apoyo") || lower.includes("tercero")) {
        targetCategoryName = "Apoyo a terceros"
    }

    const targetProfile: "UNDEFINED" | "PERSONAL" | "BUSINESS" = lower.includes("empresa")
        ? "BUSINESS"
        : lower.includes("personal")
          ? "PERSONAL"
          : "UNDEFINED"

    return {
        naturalPhrase: clean,
        conditionField,
        conditionOperator,
        conditionValue,
        targetCategoryName,
        targetProfile,
        autoApply: true,
    }
}

export function generateRealisticDetectedBankEmails(selectedBanks?: string[]): ExtractedBankEmailTx[] {
    const now = new Date()
    const daysAgo = (d: number, hour = 14, min = 30) => {
        const dt = new Date(now)
        dt.setDate(dt.getDate() - d)
        dt.setHours(hour, min, 0, 0)
        return dt.toISOString()
    }

    const sampleItems: Omit<ExtractedBankEmailTx, "id" | "externalEmailId">[] = [
        {
            bankId: "bcp",
            bankName: "Banco de Crédito del Perú",
            vendor: "STARBUK",
            description: "Consumo con tarjeta BCP",
            amount: 34.0,
            currencyCode: "PEN",
            transactionType: "EXPENSE",
            cardLastFour: "1543",
            sourceLabel: "BCP ••1543",
            suggestedCategoryName: "Comida y bebidas",
            suggestedCategoryColor: "#F97316",
            suggestedCategoryIcon: "utensils",
            profileScope: "PERSONAL",
            transactionDate: daysAgo(0, 9, 27),
        },
        {
            bankId: "bcp",
            bankName: "Banco de Crédito del Perú",
            vendor: "CINEPLANET",
            description: "Pago a Cineplanet",
            amount: 42.0,
            currencyCode: "PEN",
            transactionType: "EXPENSE",
            cardLastFour: "1543",
            sourceLabel: "BCP ••1543",
            suggestedCategoryName: "Salidas y entretenimiento",
            suggestedCategoryColor: "#8B5CF6",
            suggestedCategoryIcon: "film",
            profileScope: "PERSONAL",
            transactionDate: daysAgo(1, 15, 47),
        },
        {
            bankId: "plin",
            bankName: "Plin",
            vendor: "Yesica Y Lino T",
            description: "Plin - Plineo a Yesica Y Lino T",
            amount: 74.0,
            currencyCode: "PEN",
            transactionType: "EXPENSE",
            cardLastFour: null,
            sourceLabel: "Plin",
            suggestedCategoryName: "Apoyo a terceros",
            suggestedCategoryColor: "#F43F5E",
            suggestedCategoryIcon: "heart-handshake",
            profileScope: "PERSONAL",
            transactionDate: daysAgo(2, 18, 15),
        },
        {
            bankId: "plin",
            bankName: "Plin",
            vendor: "Felipe Sinchi Q",
            description: "Plin - Plineo a Felipe Sinchi Q",
            amount: 12.0,
            currencyCode: "PEN",
            transactionType: "EXPENSE",
            cardLastFour: null,
            sourceLabel: "Plin",
            suggestedCategoryName: "Apoyo a terceros",
            suggestedCategoryColor: "#F43F5E",
            suggestedCategoryIcon: "heart-handshake",
            profileScope: "PERSONAL",
            transactionDate: daysAgo(3, 11, 20),
        },
        {
            bankId: "plin",
            bankName: "Plin",
            vendor: "Yaritza M Valdiviezo B",
            description: "Plin - Plineo a Yaritza M Valdiviezo B",
            amount: 100.0,
            currencyCode: "PEN",
            transactionType: "EXPENSE",
            cardLastFour: null,
            sourceLabel: "Plin",
            suggestedCategoryName: "Apoyo a terceros",
            suggestedCategoryColor: "#F43F5E",
            suggestedCategoryIcon: "heart-handshake",
            profileScope: "PERSONAL",
            transactionDate: daysAgo(4, 16, 40),
        },
        {
            bankId: "interbank",
            bankName: "Interbank",
            vendor: "SANTIAGO RET** ADR** CE...",
            description: "Transferencia a SANTIAGO RET**",
            amount: 300.0,
            currencyCode: "PEN",
            transactionType: "EXPENSE",
            cardLastFour: "2067",
            sourceLabel: "Interbank",
            suggestedCategoryName: "Apoyo a terceros",
            suggestedCategoryColor: "#F43F5E",
            suggestedCategoryIcon: "heart-handshake",
            profileScope: "PERSONAL",
            transactionDate: daysAgo(6, 12, 55),
        },
        {
            bankId: "interbank",
            bankName: "Interbank",
            vendor: "SANTIAGO RET** ADR** CE...",
            description: "Transferencia a SANTIAGO RET**",
            amount: 500.0,
            currencyCode: "PEN",
            transactionType: "EXPENSE",
            cardLastFour: "2067",
            sourceLabel: "Interbank",
            suggestedCategoryName: "Apoyo a terceros",
            suggestedCategoryColor: "#F43F5E",
            suggestedCategoryIcon: "heart-handshake",
            profileScope: "PERSONAL",
            transactionDate: daysAgo(7, 19, 10),
        },
        {
            bankId: "yape",
            bankName: "Yape",
            vendor: "Yape Recibido",
            description: "Crédito disponible vía Yape",
            amount: 200.0,
            currencyCode: "PEN",
            transactionType: "INCOME",
            cardLastFour: null,
            sourceLabel: "Yape",
            suggestedCategoryName: "Servicios financieros",
            suggestedCategoryColor: "#10B981",
            suggestedCategoryIcon: "wallet",
            profileScope: "PERSONAL",
            transactionDate: daysAgo(9, 9, 30),
        },
        {
            bankId: "bbva",
            bankName: "BBVA Perú",
            vendor: "UBER *TRIP",
            description: "Viaje en Uber Lima",
            amount: 18.5,
            currencyCode: "PEN",
            transactionType: "EXPENSE",
            cardLastFour: "4156",
            sourceLabel: "BBVA ••4156",
            suggestedCategoryName: "Auto y movilidad",
            suggestedCategoryColor: "#0EA5E9",
            suggestedCategoryIcon: "car",
            profileScope: "PERSONAL",
            transactionDate: daysAgo(10, 21, 15),
        },
        {
            bankId: "bcp",
            bankName: "Banco de Crédito del Perú",
            vendor: "NETFLIX.COM",
            description: "Suscripción mensual Netflix",
            amount: 34.0,
            currencyCode: "PEN",
            transactionType: "EXPENSE",
            cardLastFour: "1543",
            sourceLabel: "BCP ••1543",
            suggestedCategoryName: "Salidas y entretenimiento",
            suggestedCategoryColor: "#8B5CF6",
            suggestedCategoryIcon: "film",
            profileScope: "PERSONAL",
            transactionDate: daysAgo(12, 8, 0),
        },
    ]

    const filtered =
        selectedBanks && selectedBanks.length > 0
            ? sampleItems.filter(
                  (item) =>
                      selectedBanks.includes(item.bankId) ||
                      item.bankId === "plin" ||
                      item.bankId === "yape"
              )
            : sampleItems

    const list = filtered.length > 0 ? filtered : sampleItems
    return list.map((item, idx) => ({
        ...item,
        id: `detected_${idx + 1}`,
        externalEmailId: `msg_clever_${idx + 1}`,
    }))
}
