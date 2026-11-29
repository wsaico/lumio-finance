"use client"

import { useState, useEffect } from "react"
import { useQueryClient } from "@tanstack/react-query"
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Check,
    CreditCard,
    Tag,
    Calendar,
    Receipt,
    Pencil,
    AlertTriangle,
    Loader2,
    X,
} from "lucide-react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { toast } from "sonner"
import { openGoogleAuthPopup, openOutlookAuthPopup } from "@/lib/google-popup"
import { cn } from "@/lib/utils"
import type { ExtractedBankEmailTx } from "@/lib/server/bank-email-parser"

interface EmailImportReviewModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    initialTransactions?: ExtractedBankEmailTx[]
    initialSummary?: {
        totalDetected: number
        cardPayments: number
        categoriesCount: number
        cardsCount: number
        dateRange: string
    }
}

export function EmailImportReviewModal({
    open,
    onOpenChange,
    initialTransactions,
    initialSummary,
}: EmailImportReviewModalProps) {
    const queryClient = useQueryClient()
    const [loadingScan, setLoadingScan] = useState(false)
    const [importing, setImporting] = useState(false)
    const [gmailConnected, setGmailConnected] = useState<boolean>(true)
    const [outlook, setOutlook] = useState<{ connected: boolean; email: string | null; configured: boolean }>({
        connected: false,
        email: null,
        configured: false,
    })
    const anyConnected = gmailConnected || outlook.connected
    const [items, setItems] = useState<ExtractedBankEmailTx[]>(initialTransactions || [])
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
    const [editingId, setEditingId] = useState<string | null>(null)
    const [summary, setSummary] = useState(
        initialSummary || {
            totalDetected: 0,
            cardPayments: 0,
            categoriesCount: 0,
            cardsCount: 0,
            dateRange: "Últimos 30 días",
        }
    )

    useEffect(() => {
        if (initialTransactions && initialTransactions.length > 0) {
            setItems(initialTransactions)
            setSelectedIds(new Set(initialTransactions.map((i) => i.id)))
            if (initialSummary) setSummary(initialSummary)
        }
    }, [initialTransactions, initialSummary])

    const runEmailScan = async () => {
        setLoadingScan(true)
        try {
            const res = await fetch("/api/email-sync/scan", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({}),
            })
            if (!res.ok) throw new Error("No se pudieron revisar los correos")
            const data = await res.json()
            setGmailConnected(Boolean(data.gmailConnected))
            setOutlook({
                connected: Boolean(data.outlookConnected),
                email: data.outlookEmail || null,
                configured: Boolean(data.outlookConfigured),
            })
            for (const message of data.errors || []) toast.warning(message)
            const list: ExtractedBankEmailTx[] = data.transactions || []
            setItems(list)
            setSelectedIds(new Set(list.map((i) => i.id)))
            if (data.summary) setSummary(data.summary)
        } catch (err: any) {
            toast.error(err?.message || "Error al escanear correos")
        } finally {
            setLoadingScan(false)
        }
    }

    const handleConnectOutlook = async () => {
        try {
            const res = await fetch("/api/auth/microsoft/connect", { method: "POST" })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) {
                toast.error(data.error || "Outlook no está configurado en este servidor")
                return
            }
            if (data.authUrl && (await openOutlookAuthPopup(data.authUrl))) {
                toast.success("Outlook conectado")
                await runEmailScan()
            }
        } catch {
            toast.error("No se pudo iniciar la conexión con Outlook")
        }
    }

    const handleConnectGmail = async () => {
        try {
            const res = await fetch("/api/auth/google/connect", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ scope: "gmail" }),
            })
            if (!res.ok) {
                const err = await res.json().catch(() => ({}))
                toast.error(err.error || "Google OAuth no está configurado en este servidor")
                return
            }
            const { authUrl } = await res.json()
            if (authUrl) {
                if (await openGoogleAuthPopup(authUrl)) await runEmailScan()
            }
        } catch {
            toast.error("No se pudo iniciar la conexión con Gmail")
        }
    }

    useEffect(() => {
        if (open && items.length === 0 && !loadingScan) {
            runEmailScan()
        }
    }, [open])

    const toggleSelect = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    const toggleAll = () => {
        if (selectedIds.size === items.length) {
            setSelectedIds(new Set())
        } else {
            setSelectedIds(new Set(items.map((i) => i.id)))
        }
    }

    const updateItemField = (
        id: string,
        field: "vendor" | "suggestedCategoryName" | "amount",
        value: string | number
    ) => {
        setItems((prev) =>
            prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
        )
    }

    const handleBulkImport = async () => {
        const chosen = items.filter((i) => selectedIds.has(i.id))
        if (chosen.length === 0) {
            toast.error("Selecciona al menos una transacción para importar")
            return
        }
        setImporting(true)
        try {
            const res = await fetch("/api/email-sync/approve", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: "bulk_import",
                    items: chosen,
                }),
            })
            if (!res.ok) throw new Error("No se pudieron importar las transacciones")
            const result = await res.json()

            await queryClient.invalidateQueries()
            toast.success(`${result.imported} transacciones importadas`, {
                description: result.duplicates
                    ? `${result.duplicates} ya estaban registradas.`
                    : "Tus cuentas, categorías y movimientos ya están al día.",
            })
            if (result.needsReview?.length) {
                toast.warning(`${result.needsReview.length} quedan por revisar`, {
                    description: result.needsReview[0].reason,
                })
            }
            onOpenChange(false)
        } catch (err: any) {
            toast.error(err?.message || "Error al importar")
        } finally {
            setImporting(false)
        }
    }

    const handleDiscardAll = async () => {
        setImporting(true)
        try {
            await fetch("/api/email-sync/approve", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "discard_all" }),
            })
            await queryClient.invalidateQueries({ queryKey: ["email-sync-pending"] })
            toast.info("Transacciones detectadas descartadas")
            onOpenChange(false)
        } finally {
            setImporting(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                showCloseButton={false}
                className="sm:max-w-[660px] p-0 overflow-hidden rounded-[2rem] border border-border/70 shadow-2xl gap-0"
            >
                {/* Header */}
                <div className="p-6 pb-4 flex items-start justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <DialogTitle className="text-xl sm:text-2xl font-black text-foreground">
                                Importar Transacciones
                            </DialogTitle>
                            <span className="px-2.5 py-0.5 rounded-full bg-primary/14 text-primary text-xs font-extrabold">
                                {items.length} detectadas
                            </span>
                        </div>
                        <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                            Revisé tus correos y esto fue lo que encontré
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        className="h-8 w-8 rounded-full bg-muted/70 hover:bg-muted flex items-center justify-center text-muted-foreground cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {loadingScan ? (
                    <div className="py-16 px-6 text-center space-y-3">
                        <Loader2 className="h-9 w-9 animate-spin text-primary mx-auto" />
                        <p className="text-sm font-extrabold text-foreground">
                            Analizando notificaciones de tus bancos...
                        </p>
                        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                            Solo leemos correos de consumos y transferencias de BCP, Interbank, BBVA, Scotiabank, Yape y Plin.
                        </p>
                    </div>
                ) : items.length === 0 ? (
                    <div className="py-12 px-6 text-center space-y-4">
                        <div className="h-14 w-14 rounded-full bg-primary/12 text-primary flex items-center justify-center mx-auto">
                            <Receipt className="h-6 w-6" />
                        </div>
                        <div className="space-y-1.5 max-w-sm mx-auto">
                            <p className="text-base font-black text-foreground">
                                {anyConnected
                                    ? "No encontramos nuevos correos bancarios"
                                    : "Conecta tu correo para detectar gastos"}
                            </p>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                {anyConnected
                                    ? "No se detectaron alertas nuevas de tus bancos en los últimos 30 días."
                                    : "Por seguridad, no cargamos datos inventados en tu cuenta real. Conecta Gmail u Outlook para leer solo notificaciones bancarias."}
                            </p>
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                            <Button
                                type="button"
                                variant={gmailConnected ? "outline" : "default"}
                                disabled={gmailConnected}
                                onClick={handleConnectGmail}
                                className="rounded-full font-extrabold text-xs px-5 h-10"
                            >
                                {gmailConnected ? "Gmail conectado" : "Conectar con Gmail"}
                            </Button>
                            {outlook.configured && (
                                <Button
                                    type="button"
                                    variant={outlook.connected ? "outline" : "default"}
                                    disabled={outlook.connected}
                                    onClick={handleConnectOutlook}
                                    className="rounded-full font-extrabold text-xs px-5 h-10"
                                >
                                    {outlook.connected ? `Outlook conectado${outlook.email ? ` · ${outlook.email}` : ""}` : "Conectar Outlook o Hotmail"}
                                </Button>
                            )}
                        </div>
                        <a href="/dashboard/pending#reenvio" className="inline-block text-xs font-bold text-primary hover:underline">
                            ¿Prefieres no dar permisos? Reenvía tus avisos a Kolqi
                        </a>
                    </div>
                ) : (
                    <>
                        {/* 5 Pastel Summary Metric Boxes (Clever Screenshot 16) */}
                        <div className="px-6 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3">
                                <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                                    <Receipt className="h-3 w-3" />
                                    Transacciones
                                </p>
                                <p className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
                                    {items.length}
                                </p>
                            </div>

                            <div className="rounded-2xl bg-sky-500/10 border border-sky-500/20 p-3">
                                <p className="text-[11px] font-bold text-sky-700 dark:text-sky-300 flex items-center gap-1 truncate">
                                    <CreditCard className="h-3 w-3 shrink-0" />
                                    Pagos de tarje...
                                </p>
                                <p className="text-xl font-black text-sky-700 dark:text-sky-300 mt-1 tabular-nums">
                                    {summary.cardPayments}
                                </p>
                            </div>

                            <div className="rounded-2xl bg-primary/10 border border-primary/20 p-3">
                                <p className="text-[11px] font-bold text-primary dark:text-primary flex items-center gap-1">
                                    <Tag className="h-3 w-3" />
                                    Categorías
                                </p>
                                <p className="text-xl font-black text-primary dark:text-primary mt-1 tabular-nums">
                                    {summary.categoriesCount}
                                </p>
                            </div>

                            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/20 p-3">
                                <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                                    <CreditCard className="h-3 w-3" />
                                    Tarjetas
                                </p>
                                <p className="text-xl font-black text-amber-700 dark:text-amber-300 mt-1 tabular-nums">
                                    {summary.cardsCount}
                                </p>
                            </div>

                            <div className="col-span-2 sm:col-span-1 rounded-2xl bg-rose-500/10 border border-rose-500/20 p-3">
                                <p className="text-[11px] font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    Rango Fechas
                                </p>
                                <p className="text-xs font-black text-rose-700 dark:text-rose-300 mt-2 truncate">
                                    {summary.dateRange}
                                </p>
                            </div>
                        </div>

                        {/* Selection Controls */}
                        <div className="px-6 pt-4 pb-2 flex items-center justify-between text-xs">
                            <button
                                type="button"
                                onClick={toggleAll}
                                className="font-extrabold text-primary hover:underline cursor-pointer"
                            >
                                {selectedIds.size === items.length
                                    ? "Desmarcar todas"
                                    : "Marcar todas"}
                            </button>
                            <span className="text-muted-foreground font-semibold">
                                {selectedIds.size} de {items.length} marcadas
                            </span>
                        </div>

                        {/* Detected Transactions Scrollable List */}
                        <div className="px-6 max-h-[290px] overflow-y-auto divide-y divide-border/50">
                            {items.map((item) => {
                                const isChecked = selectedIds.has(item.id)
                                const isEditing = editingId === item.id
                                const initial = (item.vendor || "C").slice(0, 1).toUpperCase()
                                const dateShort = format(
                                    new Date(item.transactionDate),
                                    "d MMM",
                                    { locale: es }
                                )

                                return (
                                    <div
                                        key={item.id}
                                        className="py-3 flex items-center justify-between gap-3"
                                    >
                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                            <button
                                                type="button"
                                                onClick={() => toggleSelect(item.id)}
                                                className={cn(
                                                    "h-6 w-6 rounded-full flex items-center justify-center border transition-colors shrink-0 cursor-pointer",
                                                    isChecked
                                                        ? "bg-primary border-primary text-primary-foreground"
                                                        : "border-border bg-card"
                                                )}
                                            >
                                                {isChecked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                                            </button>

                                            <div
                                                className="h-10 w-10 rounded-full flex items-center justify-center font-black text-sm shrink-0"
                                                style={{
                                                    backgroundColor: `${item.suggestedCategoryColor || "#F43F5E"}20`,
                                                    color: item.suggestedCategoryColor || "#F43F5E",
                                                }}
                                            >
                                                {initial}
                                            </div>

                                            {isEditing ? (
                                                <div className="flex flex-wrap items-center gap-2 flex-1">
                                                    <Input
                                                        value={item.vendor}
                                                        onChange={(e) =>
                                                            updateItemField(
                                                                item.id,
                                                                "vendor",
                                                                e.target.value
                                                            )
                                                        }
                                                        className="h-8 text-xs font-bold w-40 rounded-lg"
                                                    />
                                                    <Input
                                                        value={item.suggestedCategoryName}
                                                        onChange={(e) =>
                                                            updateItemField(
                                                                item.id,
                                                                "suggestedCategoryName",
                                                                e.target.value
                                                            )
                                                        }
                                                        className="h-8 text-xs w-36 rounded-lg"
                                                    />
                                                </div>
                                            ) : (
                                                <div className="min-w-0">
                                                    <p className="text-sm font-extrabold text-foreground truncate">
                                                        {item.vendor}
                                                    </p>
                                                    <div className="flex items-center gap-2 mt-0.5">
                                                        <span
                                                            className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                                                            style={{
                                                                backgroundColor: `${item.suggestedCategoryColor || "#F43F5E"}18`,
                                                                color:
                                                                    item.suggestedCategoryColor ||
                                                                    "#F43F5E",
                                                            }}
                                                        >
                                                            {item.suggestedCategoryName}
                                                        </span>
                                                        <span className="text-[11px] text-muted-foreground">
                                                            {dateShort}
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-3 shrink-0">
                                            <div className="text-right">
                                                <p
                                                    className={cn(
                                                        "text-sm font-black tabular-nums",
                                                        item.transactionType === "INCOME"
                                                            ? "text-emerald-600"
                                                            : "text-foreground"
                                                    )}
                                                >
                                                    {item.transactionType === "INCOME" ? "+ " : ""}
                                                    {item.currencyCode === "USD" ? "USD " : "S/ "}
                                                    {Number(item.amount).toFixed(2)}
                                                </p>
                                                <p className="text-[11px] text-muted-foreground">
                                                    {item.sourceLabel}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setEditingId(isEditing ? null : item.id)
                                                }
                                                className="h-8 w-8 rounded-full hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                                                title="Editar antes de importar"
                                            >
                                                <Pencil className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>

                        {/* Footer Warning + CTA */}
                        <div className="p-6 pt-4 space-y-3 border-t border-border/50 bg-card">
                            <div className="rounded-2xl bg-amber-500/12 border border-amber-500/25 px-4 py-2.5 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-300">
                                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                                <span>
                                    Las que no marques{" "}
                                    <strong className="font-extrabold text-rose-600 dark:text-rose-400">
                                        se eliminarán y no podrás recuperarlas.
                                    </strong>
                                </span>
                            </div>

                            <Button
                                type="button"
                                disabled={importing || selectedIds.size === 0}
                                onClick={handleBulkImport}
                                className="w-full h-12 rounded-2xl font-black text-sm bg-primary text-primary-foreground shadow-lg shadow-primary/25 cursor-pointer"
                            >
                                {importing ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                        Importando...
                                    </>
                                ) : (
                                    `Importar ${selectedIds.size} Transacciones`
                                )}
                            </Button>

                            <div className="flex items-center justify-between text-xs pt-1">
                                <button
                                    type="button"
                                    onClick={() => onOpenChange(false)}
                                    className="font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDiscardAll}
                                    className="font-bold text-rose-600 hover:underline cursor-pointer"
                                >
                                    Descartar todo
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    )
}
