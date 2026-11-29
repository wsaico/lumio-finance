import { useState } from 'react';
import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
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
  receiptNumber?: string;
  supplier?: string;
  walletApp?: string;
  receiptType?: string;
  duplicateReason?: string;
  image: { uri: string; mime: string; name: string };
}

const MAX_PDF_BYTES = 2_900_000;

async function pdfBase64(asset: DocumentPicker.DocumentPickerAsset): Promise<string> {
  if (Platform.OS !== 'web') return new File(asset.uri).base64();
  const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Foto, galería o PDF -> datos del comprobante. No guarda nada. */
export function useReceiptScan(onScanned: (receipt: ScannedReceipt) => void) {
  const [scanning, setScanning] = useState(false);

  /** Envía el comprobante y entrega el borrador. No guarda nada. */
  const read = async (dataUrl: string, image: ScannedReceipt['image']) => {
    const data = await apiPost<any>('/api/ai/scan-receipt', { image: dataUrl });
    if (!data?.amount) throw new Error('No encontré el monto en el comprobante');

    onScanned({
      type: data.transactionType === 'INCOME' ? 'INCOME' : 'EXPENSE',
      amount: data.amount,
      currency: data.currency || 'PEN',
      description: data.description || data.vendor || 'Comprobante',
      date: data.date || null,
      time: data.time || null,
      notes: [data.receiptType, data.receiptNumber && `Nro: ${data.receiptNumber}`].filter(Boolean).join(' · '),
      operationNumber: data.operationNumber || undefined,
      receiptNumber: data.receiptNumber || undefined,
      supplier: data.vendor || undefined,
      walletApp: data.walletApp || undefined,
      receiptType: data.receiptType || undefined,
      duplicateReason: data.possibleDuplicate?.reason,
      image,
    });
  };

  const fail = (err: any) => showAppToast.error({ title: 'No se pudo leer el comprobante', description: err?.message });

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
      await read(`data:${mime};base64,${asset.base64}`, {
        uri: asset.uri,
        mime,
        name: asset.fileName || `comprobante-${Date.now()}.jpg`,
      });
    } catch (err: any) {
      fail(err);
    } finally {
      setScanning(false);
    }
  };

  /** Boleta o factura electrónica en PDF. */
  const scanPdf = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({ type: 'application/pdf' });
      const asset = picked.canceled ? null : picked.assets?.[0];
      if (!asset) return;
      if ((asset.size ?? 0) > MAX_PDF_BYTES) throw new Error('El PDF pesa demasiado (máximo 3 MB)');
      setScanning(true);
      await read(`data:application/pdf;base64,${await pdfBase64(asset)}`, {
        uri: asset.uri,
        mime: 'application/pdf',
        name: asset.name,
      });
    } catch (err: any) {
      fail(err);
    } finally {
      setScanning(false);
    }
  };

  return { scanning, scan, scanPdf };
}
