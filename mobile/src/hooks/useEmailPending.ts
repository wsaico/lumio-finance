import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '@/lib/api-client';
import { invalidateFinancialGraph } from '@/lib/query-keys';
import { showAppToast } from '@/stores/toast-store';

export interface PendingEmail {
  id: string;
  externalEmailId: string;
  vendor: string;
  amount: number;
  currencyCode: 'PEN' | 'USD';
  transactionType: 'EXPENSE' | 'INCOME' | 'CARD_PAYMENT';
  sourceLabel: string;
  suggestedCategoryName: string;
  profileScope: 'PERSONAL' | 'BUSINESS';
  transactionDate: string;
}

interface PendingResponse {
  pending: PendingEmail[];
  gmailConnected: boolean;
  handsFreeMode: boolean;
}

/** Gastos detectados en el correo, a la espera de aprobación. */
export function useEmailPending() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['email-pending'] });
  const query = useQuery({
    queryKey: ['email-pending'],
    queryFn: () => apiGet<PendingResponse>('/api/email-sync/scan'),
  });

  const scan = useMutation({
    mutationFn: () => apiPost('/api/email-sync/scan', {}),
    onSuccess: refresh,
    onError: (err: any) => showAppToast.error({ title: 'No se pudo revisar el correo', description: err?.message }),
  });

  const decide = useMutation({
    mutationFn: ({ action, items }: { action: 'bulk_import' | 'reject'; items: PendingEmail[] }) =>
      apiPost<any>('/api/email-sync/approve', { action, items }),
    onSuccess: (result, { action }) => {
      if (action === 'reject') {
        showAppToast.info({ title: 'Descartado' });
      } else {
        if (result.imported) showAppToast.success({ title: `${result.imported} registrado(s)` });
        if (result.needsReview?.length) {
          showAppToast.warning({ title: 'Quedan por revisar', description: result.needsReview[0].reason });
        }
        invalidateFinancialGraph(queryClient);
      }
      refresh();
    },
    onError: (err: any) => showAppToast.error({ title: 'No se pudo procesar', description: err?.message }),
  });

  return { ...query, scan, decide };
}
