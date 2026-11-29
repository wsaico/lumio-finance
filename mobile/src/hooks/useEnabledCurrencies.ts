import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPatch } from '@/lib/api-client';

/** Monedas que el usuario activó; la principal va primero. Mismo dato que en la web. */
export function useEnabledCurrencies() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['enabled-currencies'],
    queryFn: async () => {
      const profile = await apiGet<any>('/api/user/preferences');
      const base: string = profile.base_currency || 'PEN';
      const list: string[] = profile.enabled_currencies || [];
      return { base, enabled: [base, ...list.filter((c) => c !== base)] };
    },
  });

  const save = useMutation({
    mutationFn: (codes: string[]) => apiPatch('/api/user/preferences', { enabled_currencies: codes }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['enabled-currencies'] });
      void queryClient.invalidateQueries({ queryKey: ['transactions', 'overview'] });
    },
  });

  return { base: data?.base, enabled: data?.enabled ?? [], ready: Boolean(data), save };
}
