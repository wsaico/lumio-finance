import { GoogleGenerativeAI, type Part } from "@google/generative-ai"

/** Único lugar donde se eligen modelos. `GEMINI_MODEL` permite fijar otro sin desplegar código. */
export function geminiModels(): string[] {
    const configured = process.env.GEMINI_MODEL?.trim()
    return Array.from(
        new Set([configured, "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash"].filter(Boolean))
    ) as string[]
}

export function parseModelJson(text: string): unknown {
    return JSON.parse(text.replace(/```json/gi, "").replace(/```/g, "").trim())
}

/** Pide JSON al modelo y prueba el siguiente si falla. */
export async function generateJson(parts: (string | Part)[]): Promise<{ data: unknown; model: string }> {
    const apiKey = process.env.GEMINI_API_KEY?.trim()
    if (!apiKey) throw new Error("Falta GEMINI_API_KEY")
    const client = new GoogleGenerativeAI(apiKey)

    let lastError: unknown
    for (const name of geminiModels()) {
        try {
            const model = client.getGenerativeModel(
                { model: name, generationConfig: { responseMimeType: "application/json", temperature: 0.1 } },
                { timeout: 15_000 }
            )
            const result = await model.generateContent(parts)
            return { data: parseModelJson(result.response.text()), model: name }
        } catch (error) {
            lastError = error
            console.warn("[GEMINI]", name, error instanceof Error ? error.message.slice(0, 200) : error)
        }
    }
    throw lastError instanceof Error ? lastError : new Error("El modelo no respondió")
}
