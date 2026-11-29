"use client"

import { useCallback, useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { useAccounts } from "@/hooks/useAccounts"
import { useSettingsStore } from "@/hooks/useSettingsStore"
import { businessIds, scopeOfMovement, type Scope } from "@/lib/finance/scope"

export function useBusiness() {
    return useQuery({
        queryKey: ["business"],
        queryFn: async (): Promise<{ name: string } | null> => {
            const res = await fetch("/api/business")
            if (!res.ok) throw new Error("No se pudo cargar tu empresa")
            return (await res.json()).business
        },
    })
}

/** Qué se está viendo: lo personal o la empresa. Vale para toda la app. */
export function useScope() {
    const stored = useSettingsStore((s) => s.activeScope)
    const setScope = useSettingsStore((s) => s.setActiveScope)
    const { data: business, isLoading } = useBusiness()
    const { accounts } = useAccounts()
    // Sin empresa todo es personal, aunque quedara elegida en este navegador
    const scope: Scope = business || isLoading ? stored : "PERSONAL"

    const ids = useMemo(() => businessIds((accounts || []) as any), [accounts])
    const inScope = useCallback((movement: object) => scopeOfMovement(movement as any, ids) === scope, [ids, scope])

    return { scope, setScope, business, inScope }
}
