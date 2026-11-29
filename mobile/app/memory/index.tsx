import { attempt } from '@/lib/attempt';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react-native';
import { ConfirmAlertModal } from '@/components/alerts/ConfirmAlertModal';
import { Card, IconButton, Label, PillButton, ScreenHeader } from '@/components/ui/kit';
import { apiGet, apiPost } from '@/lib/api-client';
import { showAppToast } from '@/stores/toast-store';
import { useAppTheme } from '@/theme/ThemeProvider';

interface Rule {
  id: string;
  naturalPhrase: string;
  conditionValue: string;
  targetCategoryName: string;
  isActive: boolean;
}

export default function MemoryScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [phrase, setPhrase] = useState('');
  const [toDelete, setToDelete] = useState<Rule | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['memory'],
    queryFn: () => apiGet<{ rules: Rule[]; handsFreeMode: boolean }>('/api/memory'),
  });

  const mutate = useMutation({
    mutationFn: (body: Record<string, unknown>) => apiPost('/api/memory', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['memory'] });
      queryClient.invalidateQueries({ queryKey: ['email-pending'] });
    },
    onError: (err: any) => showAppToast.error({ title: 'No se pudo guardar', description: err?.message }),
  });

  const create = async () => {
    const naturalPhrase = phrase.trim();
    if (!naturalPhrase) return;
    await mutate.mutateAsync({ naturalPhrase }).then(() => setPhrase(''), () => undefined);
  };

  const muted = { color: theme.textMuted, fontFamily: theme.font('600'), fontSize: 12.5 } as const;
  const strong = { color: theme.text, fontFamily: theme.font('800'), fontSize: 14 } as const;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScreenHeader title="Memoria" />
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={strong}>Modo Manos Libres</Text>
              <Text style={muted}>Registra solo los gastos de tu correo y te avisa cada día.</Text>
            </View>
            <Switch
              accessibilityLabel="Modo Manos Libres"
              value={Boolean(data?.handsFreeMode)}
              disabled={!data || mutate.isPending}
              onValueChange={(enabled) => mutate.mutate({ action: 'toggle_hands_free', enabled })}
              trackColor={{ true: theme.brand }}
            />
          </View>
        </Card>

        <Card>
          <Label>Nueva regla</Label>
          <TextInput
            accessibilityLabel="Nueva regla"
            value={phrase}
            onChangeText={setPhrase}
            onSubmitEditing={() => void create()}
            placeholder="Siempre que gaste en Uber, ponlo en Transporte"
            placeholderTextColor={theme.textMuted}
            style={{
              minHeight: 50,
              borderRadius: 25,
              paddingHorizontal: 18,
              backgroundColor: theme.muted,
              color: theme.text,
              fontFamily: theme.font('600'),
            }}
          />
          <PillButton label="Guardar regla" loading={mutate.isPending} disabled={!phrase.trim()} onPress={() => void create()} />
        </Card>

        {isLoading ? <ActivityIndicator color={theme.brand} /> : null}
        {isError ? <Text style={muted}>No se pudieron cargar las reglas.</Text> : null}
        {data && data.rules.length === 0 ? <Text style={muted}>Todavía no tienes reglas.</Text> : null}

        {data?.rules.map((rule) => (
          <Card key={rule.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={strong}>
                  {rule.conditionValue} → {rule.targetCategoryName}
                </Text>
                <Text numberOfLines={2} style={muted}>
                  {rule.naturalPhrase}
                </Text>
              </View>
              <Switch
                accessibilityLabel={`Regla activa: ${rule.conditionValue}`}
                value={rule.isActive}
                onValueChange={(isActive) => mutate.mutate({ action: 'toggle_rule', id: rule.id, isActive })}
                trackColor={{ true: theme.brand }}
              />
              <IconButton label="Eliminar regla" onPress={() => setToDelete(rule)}>
                <Trash2 size={16} color={theme.expense} />
              </IconButton>
            </View>
          </Card>
        ))}
      </ScrollView>

      <ConfirmAlertModal
        open={Boolean(toDelete)}
        onOpenChange={(open) => !open && setToDelete(null)}
        variant="danger"
        title="¿Eliminar regla?"
        description={toDelete ? `${toDelete.conditionValue} → ${toDelete.targetCategoryName}` : ''}
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (toDelete && !(await attempt(mutate.mutateAsync({ action: 'delete_rule', id: toDelete.id })))) return;
          setToDelete(null);
        }}
      />
    </View>
  );
}
