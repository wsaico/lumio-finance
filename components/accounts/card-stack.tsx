"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import { ArrowRightLeft, ChevronRight } from "lucide-react"
import { CardFace, type CardAccount as StackAccount } from "@/components/accounts/card-face"
import { cn } from "@/lib/utils"

const ACTION =
    "relative z-20 inline-flex items-center gap-1 rounded-full bg-black/25 border border-white/30 px-3 py-1 text-[11px] font-black hover:bg-black/40 whitespace-nowrap"

/**
 * Billetera horizontal: todas las tarjetas del mismo tamaño, una tras otra. La
 * elegida se marca y manda el detalle de abajo; si no caben, se desliza.
 */
export function CardStack({
    accounts,
    selectedId,
    onSelect,
    money,
    allAccounts,
}: {
    accounts: StackAccount[]
    /** Todas las cuentas, para calcular qué parte del total tiene cada una */
    allAccounts?: StackAccount[]
    selectedId?: string | null
    onSelect: (id: string) => void
    money: (amount: number, currency: string) => string
}) {
    const list = useRef<HTMLDivElement>(null)
    const current = Math.max(0, accounts.findIndex((a) => a.id === selectedId))
    const go = (index: number) => {
        const next = accounts[Math.min(accounts.length - 1, Math.max(0, index))]
        if (next) onSelect(next.id)
    }

    // La elegida siempre queda a la vista, sin mover la página
    useEffect(() => {
        const row = list.current
        const card = row?.children[current] as HTMLElement | undefined
        if (!row || !card) return
        const left = card.offsetLeft - row.offsetLeft
        if (left < row.scrollLeft || left + card.offsetWidth > row.scrollLeft + row.clientWidth) {
            row.scrollTo({ left, behavior: "smooth" })
        }
    }, [current])

    return (
        <div
            ref={list}
            role="group"
            aria-label="Tus tarjetas y cuentas"
            className="flex gap-3 h-[212px] overflow-x-auto snap-x snap-mandatory no-scrollbar py-2 px-1"
            onKeyDown={(e) => {
                if (e.key === "ArrowLeft") go(current - 1)
                if (e.key === "ArrowRight") go(current + 1)
            }}
        >
            {accounts.map((account) => {
                const selected = account.id === accounts[current]?.id

                return (
                    <div
                        key={account.id}
                        className={cn(
                            "relative h-full snap-start shrink-0 rounded-3xl overflow-hidden text-white transition-[transform,box-shadow] duration-300 ease-out motion-reduce:transition-none",
                            // Hasta tres se reparten el ancho; con más, la cuarta asoma
                            accounts.length <= 3 ? "grow basis-0 min-w-[260px] max-w-[430px]" : "w-[29%] min-w-[236px]",
                            selected
                                ? "ring-[3px] ring-white shadow-[0_10px_22px_rgba(0,0,0,0.35)] -translate-y-1"
                                : "ring-1 ring-white/20 shadow-[0_6px_14px_rgba(0,0,0,0.22)] hover:-translate-y-0.5"
                        )}
                    >
                        {/* Toda la tarjeta elige; los enlaces quedan por encima */}
                        <button
                            type="button"
                            aria-pressed={selected}
                            aria-label={`${account.name}`}
                            onClick={() => onSelect(account.id)}
                            className="absolute inset-0 z-10 cursor-pointer rounded-3xl"
                        />
                        <CardFace
                            account={account}
                            allAccounts={allAccounts || accounts}
                            money={money}
                            footer={
                                <div className="flex items-center gap-1.5">
                                    {account.accountType === "CREDIT_CARD" && (
                                        <Link href={`/dashboard/transactions/new?type=TRANSFER&toAccountId=${account.id}`} className={ACTION}>
                                            <ArrowRightLeft className="h-3 w-3" />
                                            Pagar
                                        </Link>
                                    )}
                                    <Link href={`/dashboard/accounts/${account.id}`} className={ACTION}>
                                        Ver
                                        <ChevronRight className="h-3 w-3" />
                                    </Link>
                                </div>
                            }
                        />
                    </div>
                )
            })}
        </div>
    )
}
