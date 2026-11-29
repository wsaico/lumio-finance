/**
 * Agrupa las cuentas por banco: Yape va con el BCP, Tunki con Interbank.
 * El dinero disponible y lo que se debe en tarjetas se suman aparte y nunca se
 * mezclan monedas. La app nativa tiene una copia idéntica en
 * mobile/src/lib/account-groups.ts.
 */
import { BANK_PRESETS } from './banks';

export interface GroupableAccount {
  id: string;
  name: string;
  accountType?: string;
  bankName?: string | null;
  currencyCode?: string;
  currentBalance?: number | string;
  usedBalance?: number | string | null;
}

export interface MoneyLine {
  code: string;
  amount: number;
}

export interface AccountGroup<T> {
  key: string;
  name: string;
  color: string | null;
  accounts: T[];
  /** Saldo disponible de cuentas y billeteras, por moneda */
  available: MoneyLine[];
  /** Deuda de las tarjetas de crédito, por moneda */
  owed: MoneyLine[];
}

const clean = (value?: string | null) => (value || '').trim().toLowerCase();

function presetFor(account: GroupableAccount) {
  const bank = clean(account.bankName);
  const name = clean(account.name);
  return (
    BANK_PRESETS.find((p) => bank && (p.id === bank || clean(p.name) === bank)) ||
    // Sin banco elegido, el nombre "Yape" o "Plin" basta para reconocerla
    BANK_PRESETS.find((p) => p.type === 'DIGITAL' && name === clean(p.name))
  );
}

export function groupOf(account: GroupableAccount): { key: string; name: string; color: string | null } {
  if (account.accountType === 'CASH') return { key: 'cash', name: 'Efectivo', color: null };
  const preset = presetFor(account);
  if (preset) {
    const owner = (preset.parent && BANK_PRESETS.find((p) => p.id === preset.parent)) || preset;
    return { key: owner.id, name: owner.name, color: owner.color };
  }
  const custom = (account.bankName || '').trim();
  if (custom && !['cuenta', 'efectivo'].includes(clean(custom))) {
    return { key: `custom:${clean(custom)}`, name: custom, color: null };
  }
  return { key: 'other', name: 'Otras cuentas', color: null };
}

const add = (lines: MoneyLine[], code: string, amount: number) => {
  const line = lines.find((l) => l.code === code);
  if (line) line.amount = Math.round((line.amount + amount) * 100) / 100;
  else lines.push({ code, amount: Math.round(amount * 100) / 100 });
};

export function groupAccounts<T extends GroupableAccount>(accounts: T[]): AccountGroup<T>[] {
  const groups = new Map<string, AccountGroup<T>>();
  for (const account of accounts) {
    const { key, name, color } = groupOf(account);
    const group = groups.get(key) || { key, name, color, accounts: [], available: [], owed: [] };
    group.accounts.push(account);
    const code = account.currencyCode || 'PEN';
    if (account.accountType === 'CREDIT_CARD') {
      const debt = Math.abs(Number(account.usedBalance || 0));
      if (debt > 0) add(group.owed, code, debt);
    } else {
      add(group.available, code, Number(account.currentBalance || 0));
    }
    groups.set(key, group);
  }
  // Los bancos con más cuentas primero; "Otras" y efectivo al final
  const rank = (g: AccountGroup<T>) => (g.key === 'other' ? 2 : g.key === 'cash' ? 1 : 0);
  return Array.from(groups.values()).sort(
    (a, b) => rank(a) - rank(b) || b.accounts.length - a.accounts.length || a.name.localeCompare(b.name)
  );
}
