"use client"

import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ThemeProvider as NextThemesProvider } from "next-themes"

export function Providers({ children }: { children: React.ReactNode }) {
    const [queryClient] = React.useState(() => new QueryClient({
        defaultOptions: {
            queries: {
                staleTime: 60 * 1000, // 1 minute
            },
        },
    }))

    return (
        <QueryClientProvider client={queryClient}>
            <NextThemesProvider
                attribute="class"
                // Claro por defecto: el oscuro queda como elección en Ajustes, no depende del sistema
                defaultTheme="light"
                enableSystem
                disableTransitionOnChange
            >
                {children}
                {/* Toaster removed - using global Toaster in layout.tsx instead */}
            </NextThemesProvider>
        </QueryClientProvider>
    )
}
