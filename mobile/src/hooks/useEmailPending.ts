import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { apiDelete, apiGet, apiPost } from '@/lib/api-client';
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
  outlookConnected: boolean;
  outlookEmail: string | null;
  outlookConfigured: boolean;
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

  // Outlook / Hotmail: autorización en el navegador del sistema y vuelta a la app
  const connectOutlook = useMutation({
    mutationFn: async () => {
      const redirectUri = Linking.createURL('outlook-callback');
      const { authUrl } = await apiPost<{ authUrl: string }>('/api/auth/microsoft/connect', { redirectUri });
      if (!authUrl) throw new Error('No llegó el enlace de Microsoft');
      const res = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
      if (res.type === 'success' && res.url.includes('status=connected')) return true;
      if (res.type === 'success' && res.url.includes('error=')) {
        const match = res.url.match(/error=([^&]+)/);
        throw new Error(match ? decodeURIComponent(match[1]) : 'Autorización cancelada');
      }
      return false;
    },
    onSuccess: (connected) => {
      refresh();
      if (connected) {
        showAppToast.success({ title: 'Outlook conectado', description: 'Revisando tu correo...' });
        scan.mutate();
      }
    },
    onError: (err: any) => showAppToast.error({ title: 'No se pudo conectar Outlook', description: err?.message }),
  });

  const disconnectOutlook = useMutation({
    mutationFn: () => apiDelete('/api/auth/microsoft/connect'),
    onSuccess: () => {
      refresh();
      showAppToast.info({ title: 'Outlook desconectado' });
    },
    onError: (err: any) => showAppToast.error({ title: 'No se pudo desconectar', description: err?.message }),
  });

  return { ...query, scan, decide, connectOutlook, disconnectOutlook };
}
