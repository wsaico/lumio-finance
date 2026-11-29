"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useSettingsStore } from "@/hooks/useSettingsStore"

export interface EnabledCurrencies {
    base: string
    /** Siempre empieza por la moneda principal */
    enabled: string[]
}

export function useEnabledCurrencies() {
    const queryClient = useQueryClient()
    // Al cambiar la moneda principal se vuelve a leer la lista
    const localBase = useSettingsStore((s) => s.currencyCode)
    const { data } = useQuery({
        queryKey: ["enabled-currencies", localBase],
        queryFn: async (): Promise<EnabledCurrencies> => {
            const res = await fetch("/api/user/preferences")
            if (!res.ok) throw new Error("No se pudieron cargar tus monedas")
            const profile = await res.json()
            const base: string = profile.base_currency || "PEN"
            const list: string[] = profile.enabled_currencies || []
            return { base, enabled: [base, ...list.filter((c) => c !== base)] }
        },
    })

    const save = useMutation({
        mutationFn: async (codes: string[]) => {
            const res = await fetch("/api/user/preferences", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ enabled_currencies: codes }),
            })
            if (!res.ok) throw new Error("No se pudo guardar")
        },
        onSuccess: () =>
            Promise.all([
                queryClient.invalidateQueries({ queryKey: ["enabled-currencies"] }),
                queryClient.invalidateQueries({ queryKey: ["transactions", "overview"] }),
            ]),
    })

    return { base: data?.base || "PEN", enabled: data?.enabled || ["PEN"], ready: Boolean(data), save }
}
