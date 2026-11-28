// Resuelve el alias "@/" y los imports sin extensión para ejecutar el código TS con node --test
import { registerHooks } from "node:module"
import { existsSync, statSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"

const root = new URL("../", import.meta.url)
const isFile = (path) => existsSync(path) && statSync(path).isFile()

registerHooks({
    resolve(specifier, context, nextResolve) {
        const isAlias = specifier.startsWith("@/")
        const isRelative = specifier.startsWith(".") && context.parentURL?.endsWith(".ts")
        if (isAlias || isRelative) {
            const base = fileURLToPath(
                isAlias ? new URL(specifier.slice(2), root) : new URL(specifier, context.parentURL)
            )
            const found = [base, `${base}.ts`, `${base}/index.ts`].find(isFile)
            if (found) return nextResolve(pathToFileURL(found).href, context)
        }
        return nextResolve(specifier, context)
    },
})
