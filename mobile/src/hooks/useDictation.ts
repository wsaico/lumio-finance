import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { triggerHaptic } from '@/lib/haptics';
import { showAppToast } from '@/stores/toast-store';

const MAX_MS = 30_000;

export interface DictatedAudio {
  data: string;
  mimeType: string;
}

async function readAudio(uri: string): Promise<DictatedAudio> {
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

/** Graba un audio corto y lo entrega a `onAudio`. */
export function useDictation(onAudio: (audio: DictatedAudio) => Promise<void>) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [state, setState] = useState<'idle' | 'recording' | 'sending'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recording = useRef(false);
  const callback = useRef(onAudio);

  useEffect(() => {
    callback.current = onAudio;
  });

  const finish = useCallback(async () => {
    if (!recording.current) return;
    recording.current = false;
    if (timer.current) clearTimeout(timer.current);
    setState('sending');
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      if (!recorder.uri) throw new Error('No se grabó audio');
      await callback.current(await readAudio(recorder.uri));
    } catch (err: any) {
      showAppToast.error({ title: 'No se pudo procesar el dictado', description: err?.message });
    } finally {
      setState('idle');
    }
  }, [recorder]);

  const start = useCallback(async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        showAppToast.warning({
          title: 'Permiso requerido',
          description: 'Habilita el micrófono para dictar.',
        });
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recording.current = true;
      triggerHaptic('medium');
      setState('recording');
      timer.current = setTimeout(() => void finish(), MAX_MS);
    } catch (err: any) {
      showAppToast.error({ title: 'No se pudo usar el micrófono', description: err?.message });
    }
  }, [recorder, finish]);

  // Al salir de la pantalla no se envía nada
  useEffect(
    () => () => {
      recording.current = false;
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  const toggle = useCallback(() => {
    void (recording.current ? finish() : start());
  }, [finish, start]);

  return { state, toggle };
}
