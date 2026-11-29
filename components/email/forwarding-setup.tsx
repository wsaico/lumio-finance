"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Check, Copy, ExternalLink, Forward, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

interface ForwardInfo {
    address: string
    gmailConfirmationCode: string | null
    gmailConfirmationUrl: string | null
    lastReceivedAt: string | null
    receivedCount: number
    gmailFilter: string
}

/**
 * Reenvío automático: el usuario reenvía los avisos de su banco a su dirección secreta de Kolqi.
 * No necesita dar permiso para leer su correo.
 */
export function ForwardingSetup({ className, id }: { className?: string; id?: string }) {
    const [copied, setCopied] = useState<string | null>(null)
    const { data, isLoading, refetch, isFetching } = useQuery<ForwardInfo>({
        queryKey: ["email-forward"],
        queryFn: async () => {
            const res = await fetch("/api/email-forward")
            const json = await res.json()
            if (!res.ok) throw new Error(json.error || "No se pudo cargar tu dirección")
            return json
        },
        // Mientras espera el código de Gmail, revisa cada 15 segundos
        refetchInterval: (q) => (q.state.data && !q.state.data.gmailConfirmationCode && !q.state.data.receivedCount ? 15000 : false),
    })

    const copy = async (value: string, key: string) => {
        await navigator.clipboard.writeText(value)
        setCopied(key)
        toast.success("Copiado")
        setTimeout(() => setCopied(null), 1500)
    }

    const CopyButton = ({ value, id }: { value: string; id: string }) => (
        <button
            type="button"
            onClick={() => copy(value, id)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-extrabold text-primary-foreground"
        >
            {copied === id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied === id ? "Copiado" : "Copiar"}
        </button>
    )

    const searchUrl = data ? `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(data.gmailFilter)}` : ""
    const step = "flex gap-3"
    const num = "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-tint-blue text-xs font-black text-primary"

    return (
        <section id={id} className={cn("rounded-[1.75rem] border border-border/70 bg-card p-5 sm:p-6 space-y-5", className)}>
            <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-tint-blue text-primary">
                    <Forward className="h-5 w-5" />
                </span>
                <div className="flex-1">
                    <h2 className="text-lg font-black text-foreground">Reenvío automático de tus avisos</h2>
                    <p className="text-sm text-muted-foreground">
                        Reenvía a Kolqi solo los correos de tu banco. No das permiso para leer tu correo y los gastos llegan al instante.
                    </p>
                </div>
                {data && data.receivedCount > 0 && (
                    <span className="shrink-0 rounded-full bg-emerald-500/12 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                        Activo
                    </span>
                )}
            </div>

            {isLoading || !data ? (
                <p className="text-sm text-muted-foreground">Preparando tu dirección…</p>
            ) : (
                <>
                    <div className="flex items-center gap-2 rounded-2xl bg-muted/70 px-4 py-3">
                        <code className="min-w-0 flex-1 truncate text-sm font-bold text-foreground">{data.address}</code>
                        <CopyButton value={data.address} id="address" />
                    </div>

                    <ol className="space-y-4 text-sm">
                        <li className={step}>
                            <span className={num}>1</span>
                            <div className="space-y-1">
                                <p className="font-bold text-foreground">Agrega tu dirección de Kolqi en Gmail</p>
                                <p className="text-muted-foreground">
                                    Gmail › Configuración › <strong>Reenvío y correo POP/IMAP</strong> › Agregar una dirección de reenvío › pega la dirección de arriba.
                                </p>
                                <a
                                    href="https://mail.google.com/mail/u/0/#settings/fwdandpop"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
                                >
                                    Abrir esa pantalla de Gmail <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                            </div>
                        </li>
                        <li className={step}>
                            <span className={num}>2</span>
                            <div className="w-full space-y-1.5">
                                <p className="font-bold text-foreground">Confirma con el código que manda Gmail</p>
                                {data.gmailConfirmationCode ? (
                                    <div className="flex items-center gap-2 rounded-2xl bg-tint-peach px-4 py-3">
                                        <span className="flex-1 text-xl font-black tracking-widest tabular-nums text-foreground">
                                            {data.gmailConfirmationCode}
                                        </span>
                                        <CopyButton value={data.gmailConfirmationCode} id="code" />
                                    </div>
                                ) : (
                                    <p className="flex items-center gap-2 text-muted-foreground">
                                        <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
                                        Cuando lo agregues, el código aparecerá aquí solo.
                                    </p>
                                )}
                            </div>
                        </li>
                        <li className={step}>
                            <span className={num}>3</span>
                            <div className="w-full space-y-1.5">
                                <p className="font-bold text-foreground">Crea el filtro de tus bancos</p>
                                <p className="text-muted-foreground">
                                    Abre la búsqueda, toca <strong>Crear filtro</strong> y elige <strong>Reenviarlo a</strong> tu dirección de Kolqi.
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    <a
                                        href={searchUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-extrabold text-foreground hover:bg-muted"
                                    >
                                        Abrir la búsqueda en Gmail <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                    <CopyButton value={data.gmailFilter} id="filter" />
                                </div>
                            </div>
                        </li>
                    </ol>

                    <p className="rounded-2xl bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
                        <strong className="text-foreground">¿Usas Outlook o Hotmail?</strong> Configuración › Correo › Reglas › Agregar regla: si el
                        remitente es tu banco, reenviar a tu dirección de Kolqi.
                        {data.lastReceivedAt && (
                            <>
                                {" "}
                                Último aviso recibido: {new Date(data.lastReceivedAt).toLocaleString("es-PE")}.
                            </>
                        )}
                    </p>
                </>
            )}
        </section>
    )
}
