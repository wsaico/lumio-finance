import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Camera, ImageIcon, MessageCircle, Mic, Square } from 'lucide-react-native';
import { apiPost } from '@/lib/api-client';
import { useDictation, type DictatedAudio } from '@/hooks/useDictation';
import { useReceiptScan, type ScannedReceipt } from '@/hooks/useReceiptScan';
import { Card, PillButton } from '@/components/ui/kit';
import { useSettingsStore } from '@/stores/settings-store';
import { useAppTheme } from '@/theme/ThemeProvider';
import { showAppToast } from '@/stores/toast-store';

export interface DictatedDraft {
  type: 'EXPENSE' | 'INCOME';
  amount: number;
  currency: string;
  description: string;
  categoryName: string;
  date: string | null;
}

/** Formas de registrar en orden de prioridad: dictar, chat y escanear. */
export function CaptureHub({
  onDictated,
  onScanned,
  autoStartVoice,
  autoStartScan,
}: {
  onDictated: (draft: DictatedDraft, transcript: string) => void;
  onScanned: (receipt: ScannedReceipt) => void;
  autoStartVoice?: boolean;
  autoStartScan?: boolean;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const scanEnabled = useSettingsStore((s) => s.enableAIReceiptScanning);

  const handleAudio = async (audio: DictatedAudio) => {
    const res = await apiPost<{ draft: DictatedDraft | null; transcript: string; message: string | null }>(
      '/api/ai/extract',
      { audio }
    );
    if (!res.draft) {
      showAppToast.warning({
        title: 'No entendí el movimiento',
        description: res.message || res.transcript || 'Di el monto y en qué fue.',
      });
      return;
    }
    onDictated(res.draft, res.transcript);
  };

  const { state, toggle } = useDictation(handleAudio);
  const { scanning, scan } = useReceiptScan(onScanned);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    if (autoStartVoice) {
      started.current = true;
      toggle();
    } else if (autoStartScan && scanEnabled) {
      started.current = true;
      void scan(true);
    }
  }, [autoStartVoice, autoStartScan, scanEnabled, toggle, scan]);

  const recording = state === 'recording';
  const busy = state === 'sending' || scanning;

  return (
    <Card>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={recording ? 'Detener dictado' : 'Dictar movimiento'}
          disabled={busy}
          onPress={toggle}
          style={({ pressed }) => ({
            width: 86,
            height: 86,
            borderRadius: 43,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: recording ? theme.expense : theme.brand,
            shadowColor: recording ? theme.expense : theme.brand,
            shadowOpacity: 0.35,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 8 },
            elevation: 8,
            transform: [{ scale: pressed ? 0.95 : 1 }],
          })}
        >
          {state === 'sending' ? (
            <ActivityIndicator size="large" color="#FFFFFF" />
          ) : recording ? (
            <Square size={30} color="#FFFFFF" fill="#FFFFFF" />
          ) : (
            <Mic size={36} color="#FFFFFF" />
          )}
        </Pressable>
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(15) }}
        >
          {state === 'sending' ? 'Entendiendo...' : recording ? 'Te escucho, toca para terminar' : 'Dictar'}
        </Text>
        <Text style={{ color: theme.textMuted, fontFamily: theme.font('600'), fontSize: 12 }}>
          “Gasté 25 soles en la farmacia”
        </Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <PillButton
          label="Chat"
          variant="outline"
          style={{ flex: 1 }}
          icon={<MessageCircle size={16} color={theme.brand} />}
          onPress={() => router.push('/chat' as any)}
        />
        {scanEnabled ? (
          <>
            <PillButton
              label={scanning ? 'Leyendo...' : 'Escanear'}
              variant="outline"
              style={{ flex: 1 }}
              loading={scanning}
              disabled={recording}
              icon={<Camera size={16} color={theme.brand} />}
              onPress={() => void scan(true)}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Subir captura desde la galería"
              disabled={busy || recording}
              onPress={() => void scan(false)}
              style={{
                width: 50,
                height: 50,
                borderRadius: 25,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              <ImageIcon size={18} color={theme.brand} />
            </Pressable>
          </>
        ) : null}
      </View>
    </Card>
  );
}
