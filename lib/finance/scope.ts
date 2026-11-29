/**
 * Única regla para separar lo personal de la empresa. La app nativa tiene una
 * copia idéntica en mobile/src/lib/scope.ts.
 */
export type Scope = "PERSONAL" | "BUSINESS"

/** Etiquetas internas: no son un filtro de movimientos. */
export const SYSTEM_TAGS = ["Personal", "Empresa", "DYNAMIC_BUDGET", "AUTO_RENEW"]

interface ScopedMovement {
    profile_scope?: string | null
    profileScope?: string | null
    account_id?: string | null
    accountId?: string | null
    tags?: string[] | null
    metadata?: Record<string, any> | null
}

/**
 * Un movimiento es de la empresa si así se marcó o si salió de una cuenta de la
 * empresa. Todo lo demás es personal.
 */
export function scopeOfMovement(movement: ScopedMovement, businessAccountIds: Set<string>): Scope {
    const account = movement.account_id || movement.accountId
    const business =
        movement.profile_scope === "BUSINESS" ||
        movement.profileScope === "BUSINESS" ||
        movement.metadata?.profileScope === "BUSINESS" ||
        Boolean(movement.tags?.includes("Empresa")) ||
        Boolean(account && businessAccountIds.has(account))
    return business ? "BUSINESS" : "PERSONAL"
}

export function scopeOfBudget(budget: {
    profile_scope?: string | null
    profileScope?: string | null
    include_tags?: string[] | null
    includeTags?: string[] | null
}): Scope {
    const tags = budget.include_tags || budget.includeTags || []
    return budget.profile_scope === "BUSINESS" || budget.profileScope === "BUSINESS" || tags.includes("Empresa")
        ? "BUSINESS"
        : "PERSONAL"
}

export const businessIds = (accounts: { id: string; profile_scope?: string | null; profileScope?: string | null }[]) =>
    new Set(accounts.filter((a) => (a.profile_scope || a.profileScope) === "BUSINESS").map((a) => a.id))

export const parseScope = (value?: string | null): Scope => (value === "BUSINESS" ? "BUSINESS" : "PERSONAL")
