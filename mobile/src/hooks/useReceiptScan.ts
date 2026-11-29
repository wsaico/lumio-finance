import { useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { apiPost } from '@/lib/api-client';
import { showAppToast } from '@/stores/toast-store';

export interface ScannedReceipt {
  type: 'EXPENSE' | 'INCOME';
  amount: number;
  currency: string;
  description: string;
  date: string | null;
  time: string | null;
  notes: string;
  operationNumber?: string;
  walletApp?: string;
  receiptType?: string;
  duplicateReason?: string;
  image: { uri: string; mime: string; name: string };
}

/** Foto o galería -> datos del comprobante. No guarda nada. */
export function useReceiptScan(onScanned: (receipt: ScannedReceipt) => void) {
  const [scanning, setScanning] = useState(false);

  const scan = async (useCamera: boolean) => {
    try {
      const permission = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showAppToast.warning({
          title: 'Permiso requerido',
          description: 'Habilita la cámara o la galería para escanear comprobantes.',
        });
        return;
      }
      const options = { base64: true, quality: 0.6 } as const;
      const result = useCamera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync({ ...options, mediaTypes: ['images'] });
      const asset = result.canceled ? null : result.assets?.[0];
      if (!asset?.base64) return;

      const mime = asset.mimeType || 'image/jpeg';
      setScanning(true);
      const data = await apiPost<any>('/api/ai/scan-receipt', {
        image: `data:${mime};base64,${asset.base64}`,
      });
      if (!data?.amount) throw new Error('No encontré el monto en la imagen');

      onScanned({
        type: data.transactionType === 'INCOME' ? 'INCOME' : 'EXPENSE',
        amount: data.amount,
        currency: data.currency || 'PEN',
        description: data.description || data.vendor || 'Comprobante',
        date: data.date || null,
        time: data.time || null,
        notes: [data.receiptType, data.operationNumber && `Nro. op: ${data.operationNumber}`]
          .filter(Boolean)
          .join(' · '),
        operationNumber: data.operationNumber || undefined,
        walletApp: data.walletApp || undefined,
        receiptType: data.receiptType || undefined,
        duplicateReason: data.possibleDuplicate?.reason,
        image: {
          uri: asset.uri,
          mime,
          name: asset.fileName || `comprobante-${Date.now()}.jpg`,
        },
      });
    } catch (err: any) {
      showAppToast.error({ title: 'No se pudo leer el comprobante', description: err?.message });
    } finally {
      setScanning(false);
    }
  };

  return { scanning, scan };
}
