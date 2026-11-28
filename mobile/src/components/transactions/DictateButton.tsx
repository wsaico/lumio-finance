import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleProp, Text, ViewStyle } from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { Mic, Square } from 'lucide-react-native';
import { apiPost } from '@/lib/api-client';
import { useAppTheme } from '@/theme/ThemeProvider';
import { showAppToast } from '@/stores/toast-store';

const MAX_MS = 30_000;

export interface DictatedDraft {
  type: 'EXPENSE' | 'INCOME';
  amount: number;
  currency: string;
  description: string;
  categoryName: string;
  date: string | null;
}

async function readAudio(uri: string): Promise<{ data: string; mimeType: string }> {
  if (Platform.OS !== 'web') {
    return { data: await new File(uri).base64(), mimeType: 'audio/mp4' };
  }
  const blob = await (await fetch(uri)).blob();
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return { data, mimeType: blob.type.split(';')[0] || 'audio/webm' };
}

/** Graba un audio corto y devuelve el borrador entendido. No guarda nada. */
export function DictateButton({
  onDraft,
  style,
}: {
  onDraft: (draft: DictatedDraft, transcript: string) => void | Promise<void>;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useAppTheme();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [state, setState] = useState<'idle' | 'recording' | 'sending'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const finish = async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setState('sending');
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      if (!recorder.uri) throw new Error('No se grabó audio');
      const res = await apiPost<{ draft: DictatedDraft | null; transcript: string; message: string | null }>(
        '/api/ai/extract',
        { audio: await readAudio(recorder.uri) }
      );
      if (!res.draft) {
        showAppToast.warning({
          title: 'No entendí el movimiento',
          description: res.message || res.transcript || 'Di el monto y en qué fue.',
        });
        return;
      }
      await onDraft(res.draft, res.transcript);
    } catch (err: any) {
      showAppToast.error({ title: 'No se pudo procesar el dictado', description: err?.message });
    } finally {
      setState('idle');
    }
  };

  const start = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        showAppToast.warning({
          title: 'Permiso requerido',
          description: 'Habilita el micrófono para dictar tus movimientos.',
        });
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setState('recording');
      timer.current = setTimeout(() => void finish(), MAX_MS);
    } catch (err: any) {
      showAppToast.error({ title: 'No se pudo usar el micrófono', description: err?.message });
    }
  };

  const recording = state === 'recording';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={recording ? 'Detener dictado' : 'Dictar movimiento'}
      disabled={state === 'sending'}
      onPress={() => void (recording ? finish() : start())}
      style={[style, { backgroundColor: theme.card, borderColor: recording ? theme.coral : theme.border }]}
    >
      {state === 'sending' ? (
        <ActivityIndicator size="small" color={theme.coral} />
      ) : recording ? (
        <Square size={16} color={theme.coral} />
      ) : (
        <Mic size={16} color={theme.brand} />
      )}
      <Text style={{ color: theme.text, fontFamily: theme.font('700'), fontSize: 12.5 }}>
        {state === 'sending' ? 'Entendiendo...' : recording ? 'Detener' : 'Dictar'}
      </Text>
    </Pressable>
  );
}
