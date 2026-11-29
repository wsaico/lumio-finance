import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api-client';

/** Respuesta de /api/overview: las mismas cifras que muestra la web. */
export interface OverviewAccount {
  id: string;
  name: string;
  type: string;
  currency: string;
  bankName: string | null;
  color: string | null;
  lastFour: string | null;
  amount: number;
  isCredit: boolean;
  isSavings: boolean;
  paymentDueDay: number | null;
}

export interface Overview {
  firstName: string | null;
  currency: string;
  month: string;
  income: number;
  spent: number;
  toPay: number;
  free: number;
  daysLeft: number;
  perDay: number | null;
  changeVsPrevious: number | null;
  history: { month: string; income: number; expense: number }[];
  upcoming: { title: string; amount: number; dueDate: string }[];
  categories: { id: string; name: string; color: string; icon: string; spent: number; limit: number | null }[];
  accounts: OverviewAccount[];
  totalInAccounts: number;
  cushion:
    | { available: false; reason: string }
    | { available: true; saved: number; months: number; targetMonths: number; missing: number };
  otherCurrencies: { code: string; spent: number }[];
}

export function useOverview() {
  return useQuery({
    // Prefijo "transactions": se refresca con cualquier cambio de movimientos
    queryKey: ['transactions', 'overview'],
    queryFn: () => apiGet<Overview>('/api/overview'),
  });
}
