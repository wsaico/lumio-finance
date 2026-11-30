import { useEffect, useRef } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Camera, FileText, ImageIcon, MessageCircle, Mic, Square } from 'lucide-react-native';
import { apiPost } from '@/lib/api-client';
import { useDictation, type DictatedAudio } from '@/hooks/useDictation';
import { useReceiptScan, type ScannedReceipt } from '@/hooks/useReceiptScan';
import { Card } from '@/components/ui/kit';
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
  time?: string | null;
  accountId?: string | null;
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
  const { scanning, scan, scanPdf } = useReceiptScan(onScanned);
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
        {[
          { label: 'Chat', Icon: MessageCircle, onPress: () => router.push('/chat' as any) },
          ...(scanEnabled
            ? [
                { label: scanning ? 'Leyendo' : 'Cámara', Icon: Camera, onPress: () => void scan(true) },
                { label: 'Galería', Icon: ImageIcon, onPress: () => void scan(false) },
                { label: 'PDF', Icon: FileText, onPress: () => void scanPdf() },
              ]
            : []),
        ].map(({ label, Icon, onPress }) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={label === 'PDF' ? 'Subir boleta o factura en PDF' : label}
            disabled={busy || recording}
            onPress={onPress}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: 'center',
              gap: 4,
              paddingVertical: 10,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: theme.border,
              opacity: busy || pressed ? 0.6 : 1,
            })}
          >
            <Icon size={19} color={theme.brand} />
            <Text numberOfLines={1} style={{ color: theme.text, fontFamily: theme.font('700'), fontSize: 11.5 }}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}
