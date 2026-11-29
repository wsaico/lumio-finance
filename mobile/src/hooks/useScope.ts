import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api-client';
import { businessIds, scopeOfMovement, type Scope } from '@/lib/scope';
import { useSettingsStore } from '@/stores/settings-store';

export function useBusiness() {
  return useQuery({
    queryKey: ['business'],
    queryFn: async () => (await apiGet<{ business: { name: string } | null }>('/api/business')).business,
  });
}

/** Qué se está viendo: lo personal o la empresa. Igual que en la web. */
export function useScope() {
  const stored = useSettingsStore((s) => s.activeScope);
  const setScope = useSettingsStore((s) => s.setActiveScope);
  const { data: business, isLoading } = useBusiness();
  const { data: accounts } = useQuery<any[]>({ queryKey: ['accounts'], queryFn: () => apiGet<any[]>('/api/accounts') });
  // Sin empresa todo es personal, aunque quedara elegida en este teléfono
  const scope: Scope = business || isLoading ? stored : 'PERSONAL';

  const ids = useMemo(() => businessIds(accounts || []), [accounts]);
  const inScope = useCallback((movement: object) => scopeOfMovement(movement as any, ids) === scope, [ids, scope]);

  return { scope, setScope, business, inScope };
}
