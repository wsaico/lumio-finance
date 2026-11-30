import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Mic, PencilLine, RotateCcw, Square } from 'lucide-react-native';
import { Chip, PillButton } from '@/components/ui/kit';
import { PremiumBottomSheet } from '@/components/ui/PremiumBottomSheet';
import { useAccounts } from '@/hooks/useAccounts';
import { useDictation, type DictatedAudio } from '@/hooks/useDictation';
import { useFormat } from '@/hooks/useFormat';
import { ApiError, apiPost } from '@/lib/api-client';
import { triggerHaptic } from '@/lib/haptics';
import { invalidateFinancialGraph } from '@/lib/query-keys';
import { showAppToast } from '@/stores/toast-store';
import { useAppTheme } from '@/theme/ThemeProvider';

interface VoiceDraft {
  id: string;
  type: 'EXPENSE' | 'INCOME';
  amount: number;
  currency: string;
  description: string;
  categoryName: string;
  date: string | null;
  time?: string | null;
  accountName?: string | null;
  accountId?: string | null;
  profileScope?: 'PERSONAL' | 'BUSINESS';
}

type Phase =
  | { kind: 'listening' }
  | { kind: 'thinking' }
  | { kind: 'review'; draft: VoiceDraft; transcript: string }
  | { kind: 'message'; text: string; transcript?: string };

const clean = (text: string) => text.replace(/\*\*/g, '');

function whenLabel(date: string | null, time?: string | null) {
  const today = new Date();
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const day = !date || date === key(today)
    ? 'Hoy'
    : date === key(yesterday)
      ? 'Ayer'
      : new Date(`${date}T12:00:00`).toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short' });
  if (!time) return day;
  const [h, m] = time.split(':').map(Number);
  const hour = ((h + 11) % 12) + 1;
  return `${day}, ${hour}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/**
 * Dictado rápido: escucha al abrir, entiende y muestra el resumen.
 * Si está bien, "Confirmar" lo guarda. Sin pasar por el formulario.
 */
export function VoiceQuickSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { formatMoney } = useFormat();
  const { accounts = [] } = useAccounts();
  const [phase, setPhase] = useState<Phase>({ kind: 'listening' });
  const [accountId, setAccountId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleAudio = async (audio: DictatedAudio) => {
    setPhase({ kind: 'thinking' });
    try {
      const data = await apiPost<any>('/api/ai/chat', { audio });
      if (data.actionType === 'CONFIRM_TX' && data.draft) {
        triggerHaptic('success');
        // Con una sola cuenta no hay nada que elegir
        setAccountId(data.draft.accountId || (accounts.length === 1 ? accounts[0].id : null));
        setPhase({ kind: 'review', draft: data.draft, transcript: data.transcript || '' });
      } else {
        setPhase({ kind: 'message', text: clean(data.reply || 'No entendí el movimiento.'), transcript: data.transcript });
      }
    } catch (err: any) {
      setPhase({
        kind: 'message',
        text: err instanceof ApiError ? clean(err.payload?.reply || err.message) : 'Sin conexión. Inténtalo de nuevo.',
      });
    }
  };

  const { state, toggle } = useDictation(handleAudio);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Al abrir empieza a escuchar; al cerrar se descarta lo grabado
  useEffect(() => {
    if (!open) return;
    setPhase({ kind: 'listening' });
    setAccountId(null);
    if (stateRef.current === 'idle') toggle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const close = () => {
    if (stateRef.current === 'recording') toggle();
    onClose();
  };

  const retry = () => {
    setPhase({ kind: 'listening' });
    setAccountId(null);
    toggle();
  };

  const confirm = async () => {
    if (phase.kind !== 'review' || !accountId) return;
    const account = accounts.find((a: any) => a.id === accountId);
    setSaving(true);
    try {
      const data = await apiPost<any>('/api/ai/chat', {
        confirm: { kind: 'transaction', draft: { ...phase.draft, accountId, accountName: account?.name || null } },
      });
      if (data.actionType === 'TX_CREATED') {
        invalidateFinancialGraph(queryClient);
        triggerHaptic('success');
        showAppToast.success({ title: 'Registrado', description: `${phase.draft.description} · ${account?.name || ''}` });
        onClose();
      } else {
        showAppToast.warning({ title: 'No se registró', description: clean(data.reply || '') });
      }
    } catch (err: any) {
      // Se puede reintentar: el servidor no duplica
      showAppToast.error({ title: 'No se pudo registrar', description: err?.message });
    } finally {
      setSaving(false);
    }
  };

  const edit = () => {
    onClose();
    router.push(`/transactions/new${accountId ? `?accountId=${accountId}` : ''}` as any);
  };

  const label = { color: theme.textMuted, fontFamily: theme.font('700'), fontSize: 11.5 } as const;
  const value = { color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(14.5) } as const;

  const listening = phase.kind === 'listening';
  const footer =
    phase.kind === 'review' ? (
      <View style={{ gap: 8 }}>
        <PillButton
          label={accountId ? 'Confirmar' : 'Elige la cuenta'}
          loading={saving}
          disabled={!accountId}
          icon={<Check size={17} color="#FFFFFF" />}
          onPress={confirm}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <PillButton label="Volver a dictar" variant="outline" style={{ flex: 1 }} icon={<RotateCcw size={15} color={theme.text} />} onPress={retry} />
          <PillButton label="Editar" variant="outline" style={{ flex: 1 }} icon={<PencilLine size={15} color={theme.text} />} onPress={edit} />
        </View>
      </View>
    ) : phase.kind === 'message' ? (
      <PillButton label="Volver a dictar" icon={<Mic size={16} color="#FFFFFF" />} onPress={retry} />
    ) : null;

  return (
    <PremiumBottomSheet open={open} onClose={close} title="Dictar un movimiento" footer={footer}>
      {listening || phase.kind === 'thinking' ? (
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 18 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={state === 'recording' ? 'Terminar de dictar' : 'Empezar a dictar'}
            disabled={phase.kind === 'thinking'}
            onPress={toggle}
            style={({ pressed }) => ({
              width: 96,
              height: 96,
              borderRadius: 48,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: state === 'recording' ? theme.expense : theme.brand,
              transform: [{ scale: pressed ? 0.95 : 1 }],
            })}
          >
            {phase.kind === 'thinking' || state === 'sending' ? (
              <ActivityIndicator size="large" color="#FFFFFF" />
            ) : state === 'recording' ? (
              <Square size={32} color="#FFFFFF" fill="#FFFFFF" />
            ) : (
              <Mic size={38} color="#FFFFFF" />
            )}
          </Pressable>
          <Text accessibilityLiveRegion="polite" style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(16) }}>
            {phase.kind === 'thinking' || state === 'sending'
              ? 'Entendiendo...'
              : state === 'recording'
                ? 'Te escucho. Toca para terminar'
                : 'Toca para dictar'}
          </Text>
          <Text style={{ color: theme.textMuted, fontFamily: theme.font('600'), fontSize: 12.5, textAlign: 'center' }}>
            “Ayer gasté 85 soles en pasaje desde Yape a las 4 de la tarde”
          </Text>
        </View>
      ) : null}

      {phase.kind === 'message' ? (
        <View style={{ gap: 8 }}>
          {phase.transcript ? <Text style={label}>Escuché: “{phase.transcript}”</Text> : null}
          <Text style={value}>{phase.text}</Text>
        </View>
      ) : null}

      {phase.kind === 'review' ? (
        <View style={{ gap: 14 }}>
          {phase.transcript ? <Text style={label}>Escuché: “{phase.transcript}”</Text> : null}

          <View style={{ alignItems: 'center', gap: 2 }}>
            <Text style={label}>{phase.draft.type === 'INCOME' ? 'INGRESO' : 'GASTO'}</Text>
            <Text style={{ color: phase.draft.type === 'INCOME' ? theme.income : theme.text, fontFamily: theme.font('800'), fontSize: 34 }}>
              {formatMoney(phase.draft.amount, phase.draft.currency)}
            </Text>
            <Text style={value}>{phase.draft.description}</Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, borderRadius: 16, backgroundColor: theme.muted, padding: 12, gap: 2 }}>
              <Text style={label}>Categoría</Text>
              <Text numberOfLines={1} style={value}>{phase.draft.categoryName}</Text>
            </View>
            <View style={{ flex: 1, borderRadius: 16, backgroundColor: theme.muted, padding: 12, gap: 2 }}>
              <Text style={label}>Cuándo</Text>
              <Text numberOfLines={1} style={value}>{whenLabel(phase.draft.date, phase.draft.time)}</Text>
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={label}>
              {accountId
                ? 'Cuenta'
                : phase.draft.accountName
                  ? `No encontré la cuenta “${phase.draft.accountName}”. Elige una:`
                  : '¿De qué cuenta salió? Elige una:'}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {accounts.map((a: any) => (
                <Chip key={a.id} label={a.name} selected={a.id === accountId} onPress={() => setAccountId(a.id)} />
              ))}
            </ScrollView>
          </View>
        </View>
      ) : null}
    </PremiumBottomSheet>
  );
}
