"use client"

import { groupAccounts, type GroupableAccount } from "@/lib/account-groups"
import { useFormat } from "@/hooks/useFormat"
import { useSettingsStore } from "@/hooks/useSettingsStore"

// "BCP" se lee completo; "Banco Falabella" queda en "BF"
const initials = (name: string) => {
  const words = name.split(" ").filter(Boolean)
  if (words.length > 1) return words.map((w) => w[0]).join("").slice(0, 3).toUpperCase()
  return name.slice(0, name.length <= 4 ? 4 : 2).toUpperCase()
}

/** Tu dinero por banco: Yape aparece dentro del BCP. Igual que en la app. */
export function AccountGroups({ accounts, onOpen }: { accounts: GroupableAccount[]; onOpen: (id: string) => void }) {
    const { formatMoney } = useFormat()
    const { isBalanceVisible } = useSettingsStore()
    const groups = groupAccounts(accounts)
    // Solo aporta cuando algún banco reúne varias cuentas
    if (!groups.some((g) => g.accounts.length > 1)) return null
    const money = (amount: number, code: string) => (isBalanceVisible ? formatMoney(amount, code) : "••••")

    return (
        <section className="space-y-3">
            <div>
                <h2 className="text-base font-black text-foreground">Por banco</h2>
                <p className="text-xs text-muted-foreground">Tus cuentas, billeteras y tarjetas juntas según su banco</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {groups.map((group) => (
                    <div key={group.key} className="card-modern space-y-3 p-4">
                        <div className="flex items-center gap-3">
                            <span
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xs font-black text-white"
                                style={{ backgroundColor: group.color || "var(--primary)" }}
                            >
                                {initials(group.name)}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-extrabold text-foreground">{group.name}</span>
                                <span className="block text-[11px] font-semibold text-muted-foreground">
                                    {group.accounts.length} {group.accounts.length === 1 ? "cuenta" : "cuentas"}
                                </span>
                            </span>
                            <span className="text-right">
                                {group.available.map((line) => (
                                    <span key={line.code} className="block text-sm font-black tabular-nums text-foreground">
                                        {money(line.amount, line.code)}
                                    </span>
                                ))}
                                {group.owed.map((line) => (
                                    <span key={line.code} className="block text-[11px] font-bold tabular-nums text-brand-orange">
                                        Debes {money(line.amount, line.code)}
                                    </span>
                                ))}
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {group.accounts.map((account) => (
                                <button
                                    key={account.id}
                                    type="button"
                                    onClick={() => onOpen(account.id)}
                                    className="rounded-full bg-muted/70 px-3 py-1 text-[11px] font-bold text-foreground hover:bg-primary/10 cursor-pointer"
                                >
                                    {account.name}
                                </button>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </section>
    )
}
