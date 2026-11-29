import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { Brain, Camera, FileText, Mic, Send, Square } from 'lucide-react-native';
import { Chip, IconButton, PillButton, ScreenHeader } from '@/components/ui/kit';
import { useDictation } from '@/hooks/useDictation';
import { useReceiptScan } from '@/hooks/useReceiptScan';
import { ApiError, apiPost } from '@/lib/api-client';
import { generateClientRequestId } from '@/lib/offline-queue';
import { invalidateFinancialGraph } from '@/lib/query-keys';
import { useSettingsStore } from '@/stores/settings-store';
import { useAppTheme } from '@/theme/ThemeProvider';

type Proposal =
  | { kind: 'transaction'; draft: any }
  | { kind: 'rule'; rule: any }
  | { kind: 'budget' | 'goal' | 'reminder' | 'account'; draft: any; title: string; lines: string[]; button: string };

const CREATED_LINKS: Record<string, { href: string; label: string }> = {
  budget: { href: '/budgets', label: 'Ver presupuestos' },
  goal: { href: '/savings-goals', label: 'Ver metas' },
  reminder: { href: '/subscriptions', label: 'Ver recordatorios' },
  account: { href: '/(tabs)/accounts', label: 'Ver cuentas' },
};

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  confirm?: Proposal;
  /** Dónde ver lo que se acaba de crear */
  link?: { href: string; label: string };
}

const SUGGESTIONS = [
  '¿Cuánto gasté este mes?',
  'Gasté 25 soles en Uber',
  'Crea un presupuesto',
  'Crea una meta de ahorro',
  'Crea un recordatorio de pago',
  'Crea una cuenta',
];

/** El servidor exige un UUID para no duplicar al confirmar dos veces. */
const uuid = () =>
  'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

const clean = (text: string) => text.replace(/\*\*/g, '');

export default function ChatScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scanEnabled = useSettingsStore((s) => s.enableAIReceiptScanning);

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Cuéntame un gasto o pídeme crear un presupuesto, una meta, un recordatorio, una cuenta o una regla. Antes de guardar siempre te pido confirmar.',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const add = (message: Omit<Message, 'id'>) =>
    setMessages((prev) => [...prev, { ...message, id: generateClientRequestId() }]);

  const run = async (body: Record<string, unknown>) => {
    setSending(true);
    try {
      const history = messages
        .filter((m) => m.id !== 'welcome')
        .slice(-4)
        .map((m) => ({ role: m.role, text: m.text }));
      const data = await apiPost<any>('/api/ai/chat', { ...body, history });
      if (data.transcript) add({ role: 'user', text: `🎙️ ${data.transcript}` });
      add({
        role: 'assistant',
        text: clean(data.reply || ''),
        confirm:
          data.actionType === 'CONFIRM_TX'
            ? { kind: 'transaction', draft: data.draft }
            : data.actionType === 'CONFIRM_RULE'
              ? { kind: 'rule', rule: data.rule }
              : data.actionType === 'CONFIRM_ACTION'
                ? data.proposal
                : undefined,
        link:
          data.actionType === 'ACTION_CREATED'
            ? CREATED_LINKS[(body.confirm as { kind: string }).kind]
            : undefined,
      });
      if (data.actionType === 'TX_CREATED') invalidateFinancialGraph(queryClient);
      // Presupuestos, metas, recordatorios y cuentas alimentan varias pantallas
      if (data.actionType === 'ACTION_CREATED') queryClient.invalidateQueries();
      if (data.actionType === 'RULE_CREATED') queryClient.invalidateQueries({ queryKey: ['memory'] });
      return true;
    } catch (err: any) {
      add({
        role: 'assistant',
        text:
          err instanceof ApiError
            ? clean(err.payload?.reply || err.message)
            : 'Sin conexión. Inténtalo de nuevo.',
      });
      return false;
    } finally {
      setSending(false);
    }
  };

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || sending) return;
    setInput('');
    add({ role: 'user', text: message });
    await run({ message });
  };

  const { state: voice, toggle } = useDictation(async (audio) => {
    await run({ audio });
  });

  const { scanning, scan, scanPdf } = useReceiptScan((receipt) => {
    add({ role: 'user', text: '📷 Comprobante' });
    add({
      role: 'assistant',
      text: receipt.duplicateReason ? `Leí tu comprobante. Posible duplicado: ${receipt.duplicateReason}` : 'Leí tu comprobante.',
      confirm: {
        kind: 'transaction',
        draft: {
          id: uuid(),
          type: receipt.type,
          amount: receipt.amount,
          currency: receipt.currency,
          description: receipt.description.slice(0, 120),
          categoryName: 'Otros',
          date: receipt.date,
          documentKind: receipt.receiptType || receipt.walletApp,
          documentNumber: receipt.receiptNumber || receipt.operationNumber,
          supplier: receipt.supplier,
        },
      },
    });
  });

  const resolve = async (message: Message, accept: boolean) => {
    if (!message.confirm || sending) return;
    const clear = () =>
      setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, confirm: undefined } : m)));
    if (!accept) {
      clear();
      add({ role: 'assistant', text: 'Descartado. No guardé nada.' });
      return;
    }
    // Si falla, la propuesta queda para reintentar (el servidor no duplica)
    if (await run({ confirm: message.confirm })) clear();
  };

  const recording = voice === 'recording';
  const busy = sending || scanning || voice === 'sending';

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
      style={{ flex: 1, backgroundColor: theme.bg }}
    >
      <ScreenHeader
        title="Lumio AI"
        right={
          <IconButton label="Ver reglas de memoria" onPress={() => router.push('/memory' as any)}>
            <Brain size={18} color={theme.brand} />
          </IconButton>
        }
      />

      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        contentContainerStyle={{ padding: 16, gap: 12 }}
      >
        {messages.map((m) => (
          <View key={m.id} style={{ alignItems: m.role === 'user' ? 'flex-end' : 'flex-start', gap: 8 }}>
            <View
              style={{
                maxWidth: '88%',
                borderRadius: 24,
                paddingHorizontal: 16,
                paddingVertical: 12,
                backgroundColor: m.role === 'user' ? theme.brand : theme.card,
                borderWidth: m.role === 'user' ? 0 : 1,
                borderColor: theme.border,
              }}
            >
              <Text
                style={{
                  color: m.role === 'user' ? '#FFFFFF' : theme.text,
                  fontFamily: theme.font(m.role === 'user' ? '700' : '500'),
                  fontSize: theme.sp(13.5),
                  lineHeight: theme.sp(20),
                }}
              >
                {m.text}
              </Text>
            </View>

            {m.link ? (
              <PillButton label={m.link.label} variant="outline" onPress={() => router.push(m.link!.href as any)} />
            ) : null}

            {m.confirm ? (
              <View
                style={{
                  width: '92%',
                  gap: 10,
                  padding: 14,
                  borderRadius: 22,
                  borderWidth: 2,
                  borderColor: theme.brand,
                  backgroundColor: theme.card,
                }}
              >
                {m.confirm.kind === 'transaction' ? (
                  <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: 13 }}>
                    {m.confirm.draft.type === 'INCOME' ? 'Ingreso' : 'Gasto'} · {m.confirm.draft.currency}{' '}
                    {Number(m.confirm.draft.amount).toFixed(2)} · {m.confirm.draft.description} ·{' '}
                    {m.confirm.draft.categoryName}
                    {m.confirm.draft.date ? ` · ${m.confirm.draft.date}` : ''}
                  </Text>
                ) : null}
                {'lines' in m.confirm ? (
                  <View style={{ gap: 2 }}>
                    <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: 14 }}>{m.confirm.title}</Text>
                    {m.confirm.lines.map((line) => (
                      <Text key={line} style={{ color: theme.textMuted, fontFamily: theme.font('600'), fontSize: 13 }}>
                        {line}
                      </Text>
                    ))}
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <PillButton
                    label={'button' in m.confirm ? m.confirm.button : m.confirm.kind === 'rule' ? 'Guardar regla' : 'Registrar'}
                    style={{ flex: 1 }}
                    disabled={busy}
                    onPress={() => void resolve(m, true)}
                  />
                  <PillButton label="Descartar" variant="outline" disabled={busy} onPress={() => void resolve(m, false)} />
                </View>
              </View>
            ) : null}
          </View>
        ))}

        {busy ? <ActivityIndicator color={theme.brand} /> : null}

        {messages.length === 1 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SUGGESTIONS.map((s) => (
              <Chip key={s} label={s} onPress={() => void send(s)} />
            ))}
          </View>
        ) : null}
      </ScrollView>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 12,
          paddingTop: 10,
          paddingBottom: Math.max(insets.bottom, 12),
          backgroundColor: theme.card,
          borderTopWidth: 1,
          borderTopColor: theme.border,
        }}
      >
        {scanEnabled ? (
          <IconButton label="Escanear comprobante" onPress={() => void scan(false)}>
            <Camera size={18} color={theme.brand} />
          </IconButton>
        ) : null}
        {scanEnabled ? (
          <IconButton label="Subir boleta o factura en PDF" onPress={() => void scanPdf()}>
            <FileText size={18} color={theme.brand} />
          </IconButton>
        ) : null}
        <TextInput
          accessibilityLabel="Mensaje"
          value={input}
          onChangeText={setInput}
          onSubmitEditing={() => void send(input)}
          placeholder="Pregunta o cuenta un gasto..."
          placeholderTextColor={theme.textMuted}
          returnKeyType="send"
          style={{
            flex: 1,
            height: 48,
            borderRadius: 24,
            paddingHorizontal: 18,
            backgroundColor: theme.muted,
            color: theme.text,
            fontFamily: theme.font('600'),
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={input.trim() ? 'Enviar' : recording ? 'Detener dictado' : 'Dictar'}
          disabled={busy}
          onPress={() => (input.trim() ? void send(input) : toggle())}
          style={{
            width: 50,
            height: 50,
            borderRadius: 25,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: recording ? theme.expense : theme.brand,
            opacity: busy ? 0.6 : 1,
          }}
        >
          {input.trim() ? (
            <Send size={18} color="#FFFFFF" />
          ) : recording ? (
            <Square size={16} color="#FFFFFF" fill="#FFFFFF" />
          ) : (
            <Mic size={20} color="#FFFFFF" />
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
