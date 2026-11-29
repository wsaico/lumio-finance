import { useState } from 'react';
import { ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, PillButton, ScreenHeader } from '@/components/ui/kit';
import { PremiumBottomSheet } from '@/components/ui/PremiumBottomSheet';
import { useBusiness, useScope } from '@/hooks/useScope';
import { apiGet, apiPost, apiPut } from '@/lib/api-client';
import { showAppToast } from '@/stores/toast-store';
import { useAppTheme } from '@/theme/ThemeProvider';

const MAX_CATEGORIES = 5;

export default function BusinessScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const { data: business } = useBusiness();
  const { setScope } = useScope();
  const [name, setName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const value = name ?? business?.name ?? '';

  const { data: categories } = useQuery({
    queryKey: ['categories', 'expense'],
    queryFn: () => apiGet<any>('/api/categories'),
    select: (data: any) => (Array.isArray(data) ? data.filter((c) => c.type !== 'INCOME') : data?.expense || []),
  });

  const run = async (action: () => Promise<void>) => {
    setSaving(true);
    try {
      await action();
    } catch (error: any) {
      showAppToast.error({ title: 'No se pudo guardar', description: error?.message });
    } finally {
      setSaving(false);
    }
  };

  const save = () =>
    run(async () => {
      const created = !business;
      await apiPut('/api/business', { name: value });
      await queryClient.invalidateQueries({ queryKey: ['business'] });
      setName(null);
      showAppToast.success({ title: created ? 'Empresa creada' : 'Nombre actualizado' });
      if (created) {
        setScope('BUSINESS');
        setMigrating(true);
      }
    });

  const migrate = () =>
    run(async () => {
      const { moved } = await apiPost<{ moved: number }>('/api/business', { categoryIds: chosen });
      await queryClient.invalidateQueries();
      setMigrating(false);
      setChosen([]);
      showAppToast.success({ title: `Movimientos mudados: ${moved}` });
    });

  const text = { color: theme.text, fontFamily: theme.font('700'), fontSize: theme.sp(14) };
  const muted = { color: theme.textMuted, fontFamily: theme.font('500'), fontSize: theme.sp(12.5) };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScreenHeader title="Empresa" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Text style={muted}>Separa las finanzas de tu negocio de las personales.</Text>
        <Card>
          <View style={{ gap: 12 }}>
            <Text style={[text, { fontFamily: theme.font('800'), fontSize: theme.sp(16) }]}>
              {business ? 'Tu empresa' : 'Crea tu empresa'}
            </Text>
            <TextInput
              accessibilityLabel="Nombre de la empresa"
              value={value}
              onChangeText={setName}
              maxLength={80}
              placeholder="Nombre de tu negocio"
              placeholderTextColor={theme.textMuted}
              style={[text, { height: 48, borderRadius: 16, paddingHorizontal: 14, backgroundColor: theme.muted }]}
            />
            <PillButton
              label={business ? 'Guardar nombre' : 'Crear empresa'}
              disabled={saving || value.trim().length < 2 || value.trim() === business?.name}
              onPress={() => void save()}
            />
            {business ? (
              <PillButton label="Mudar categorías a la empresa" variant="outline" onPress={() => setMigrating(true)} />
            ) : null}
          </View>
        </Card>
      </ScrollView>

      <PremiumBottomSheet open={migrating} onClose={() => setMigrating(false)} title="¿Mudar categorías?">
        <View style={{ gap: 10, padding: 4 }}>
          <Text style={muted}>
            Elige hasta {MAX_CATEGORIES}. Se mueve la categoría completa, con todos sus movimientos.
          </Text>
          <ScrollView style={{ maxHeight: 320 }}>
            {(categories || []).map((category: any) => {
              const on = chosen.includes(category.id);
              return (
                <View key={category.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 }}>
                  <Text style={text}>{category.name}</Text>
                  <Switch
                    accessibilityLabel={category.name}
                    value={on}
                    disabled={!on && chosen.length >= MAX_CATEGORIES}
                    onValueChange={(next) => setChosen((list) => (next ? [...list, category.id] : list.filter((id) => id !== category.id)))}
                    trackColor={{ true: theme.brand, false: theme.border }}
                  />
                </View>
              );
            })}
          </ScrollView>
          <PillButton label={`Mudar ${chosen.length || ''}`.trim()} disabled={saving || chosen.length === 0} onPress={() => void migrate()} />
        </View>
      </PremiumBottomSheet>
    </View>
  );
}
