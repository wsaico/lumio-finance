import { attempt } from '@/lib/attempt';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpDown,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  Paperclip,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { CaptureHub, type DictatedDraft } from '@/components/capture/CaptureHub';
import { ConfirmAlertModal } from '@/components/alerts/ConfirmAlertModal';
import { Card, Chip, IconButton, Label, PillButton, ScreenHeader } from '@/components/ui/kit';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { PremiumBottomSheet } from '@/components/ui/PremiumBottomSheet';
import { PremiumCalculator } from '@/components/ui/PremiumCalculator';
import { PremiumCategoryPicker } from '@/components/ui/PremiumCategoryPicker';
import { PremiumDatePicker } from '@/components/ui/PremiumDatePicker';
import { PremiumTimePicker } from '@/components/ui/PremiumTimePicker';
import { useAccounts } from '@/hooks/useAccounts';
import { useBudget } from '@/hooks/useBudget';
import { useCategories } from '@/hooks/useCategories';
import { useFormat } from '@/hooks/useFormat';
import { useLearnCategory, useSmartCategories } from '@/hooks/useSmartCategories';
import { useSavingsGoals } from '@/hooks/useSavingsGoals';
import { useTags } from '@/hooks/useTags';
import { useTransactions } from '@/hooks/useTransactions';
import { useTransactionSuggestions } from '@/hooks/useTransactionSuggestions';
import type { ScannedReceipt } from '@/hooks/useReceiptScan';
import { apiPost, apiUploadFormData } from '@/lib/api-client';
import { getCurrencySymbol } from '@/lib/currencies';
import { formatAccountPillName } from '@/lib/format';
import { triggerHaptic } from '@/lib/haptics';
import { safeGoBack } from '@/lib/navigation';
import { isExtraIncomeKeyword } from '@/lib/peru-insights';
import { invalidateFinancialGraph } from '@/lib/query-keys';
import { useSettingsStore } from '@/stores/settings-store';
import { showAppToast } from '@/stores/toast-store';
import { useAppTheme } from '@/theme/ThemeProvider';

type TxType = 'EXPENSE' | 'INCOME' | 'TRANSFER';
type Mode = 'DEFAULT' | 'UPCOMING' | 'SUBSCRIPTION' | 'RECURRING';
type Recurrence = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

const MODES: { id: Mode; label: string; help: string }[] = [
  { id: 'DEFAULT', label: 'Ya ocurrió', help: 'Actualiza el saldo al guardar.' },
  { id: 'UPCOMING', label: 'Próximamente', help: 'Pago único futuro: no descuenta hasta marcarlo como pagado.' },
  { id: 'SUBSCRIPTION', label: 'Suscripción', help: 'Se repite y aparece en Suscripciones.' },
  { id: 'RECURRING', label: 'Repetitivo', help: 'Alquiler, sueldo o servicios que se repiten.' },
];

const UNITS: { id: Recurrence; label: string }[] = [
  { id: 'DAILY', label: 'Días' },
  { id: 'WEEKLY', label: 'Semanas' },
  { id: 'MONTHLY', label: 'Meses' },
  { id: 'YEARLY', label: 'Años' },
];

export interface TransactionComposerProps {
  initialData?: any;
  initialType?: TxType;
  initialAccountId?: string;
  initialToAccountId?: string;
  initialMode?: Mode;
  autoStartScan?: boolean;
  autoStartVoice?: boolean;
}

/** Registrar o editar un movimiento: dictar, chat, escanear o escribir, en una sola pantalla. */
export function TransactionComposer({
  initialData,
  initialType = 'EXPENSE',
  initialAccountId,
  initialToAccountId,
  initialMode,
  autoStartScan,
  autoStartVoice,
}: TransactionComposerProps) {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { formatMoney } = useFormat();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const settings = useSettingsStore();
  const { accounts } = useAccounts();
  const { categories } = useCategories();
  const { createTransaction, updateTransaction, deleteTransaction } = useTransactions({});
  const { data: goals = [] } = useSavingsGoals('ACTIVE');
  const { tags: userTags, createTag } = useTags();
  const learnCategory = useLearnCategory();

  const meta = initialData?.metadata || {};
  const [type, setType] = useState<TxType>(
    initialData?.transaction_type || initialData?.transactionType || initialData?.type || initialType
  );
  const [amount, setAmount] = useState<string>(initialData?.amount?.toString() || '');
  const [description, setDescription] = useState<string>(initialData?.description || '');
  const [notes, setNotes] = useState<string>(initialData?.notes || '');
  const [date, setDate] = useState<Date>(() => {
    const raw = initialData?.transaction_date || initialData?.transactionDate;
    return raw ? new Date(raw) : new Date();
  });
  const [accountId, setAccountId] = useState<string>(
    initialData?.account_id || initialData?.accountId || initialAccountId || ''
  );
  const [toAccountId, setToAccountId] = useState<string>(
    initialData?.transfer_to_account_id || initialData?.transferToAccountId || initialToAccountId || ''
  );
  const [categoryId, setCategoryId] = useState<string>(
    initialData?.expense_category_id ||
      initialData?.expenseCategoryId ||
      initialData?.income_category_id ||
      initialData?.incomeCategoryId ||
      initialData?.categoryId ||
      ''
  );
  const [subcategoryId, setSubcategoryId] = useState<string>(
    initialData?.sub_category_id || initialData?.subcategoryId || ''
  );
  const [manualCategory, setManualCategory] = useState(Boolean(initialData));
  const [tags, setTags] = useState<string[]>(Array.isArray(initialData?.tags) ? initialData.tags : []);
  const [newTag, setNewTag] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState<string>(
    initialData?.attachment_url || initialData?.attachmentUrl || ''
  );

  const [mode, setMode] = useState<Mode>(meta.mode || initialMode || 'DEFAULT');
  const [recurrence, setRecurrence] = useState<Recurrence>(
    meta.recurrence || (initialMode === 'SUBSCRIPTION' || initialMode === 'RECURRING' ? 'MONTHLY' : 'NONE')
  );
  const [interval, setIntervalValue] = useState<number>(meta.recurrenceInterval || 1);
  const [payState, setPayState] = useState<'PENDING' | 'PAID_TODAY'>(meta.initialPaymentState || 'PENDING');
  const [limitMode, setLimitMode] = useState<'FOREVER' | 'UNTIL_DATE' | 'COUNT'>(
    meta.recurrenceLimitMode || 'FOREVER'
  );
  const [count, setCount] = useState<number>(meta.recurrenceCount || 12);
  const [endDate, setEndDate] = useState<Date>(() => {
    if (meta.recurrenceEndDate) return new Date(`${meta.recurrenceEndDate}T12:00:00`);
    const next = new Date();
    next.setFullYear(next.getFullYear() + 1);
    return next;
  });
  const [reminderDays, setReminderDays] = useState<number>(meta.reminderDays ?? 3);
  const [autoPay, setAutoPay] = useState<boolean>(meta.isAutoExecute ?? settings.defaultAutoPayRecurring);

  const [showMore, setShowMore] = useState(
    Boolean(initialData && (initialData.notes || attachmentUrl || tags.length))
  );
  const [calcOpen, setCalcOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [captureSource, setCaptureSource] = useState('');
  const [scannedMeta, setScannedMeta] = useState<Record<string, string | undefined> | null>(null);
  const [payFirst, setPayFirst] = useState(true);
  const [openAssistant, setOpenAssistant] = useState(false);

  const account = accounts.find((a) => a.id === accountId);
  const destination = accounts.find((a) => a.id === toAccountId);
  const symbol = getCurrencySymbol(account?.currencyCode);
  const category = categories.find((c: any) => c.id === categoryId);
  const subcategory = category?.subcategories?.find((s: any) => s.id === subcategoryId);
  const moreOpen = showMore || mode !== 'DEFAULT';
  const payFirstGoal = goals.find((g) => g.id === settings.payYourselfFirstGoalId) || goals[0] || null;

  // Cuenta por defecto cuando llegan las cuentas
  useEffect(() => {
    if (!accounts.length || accountId) return;
    const candidate =
      accounts.find((a) => a.id !== initialToAccountId && a.accountType !== 'CREDIT_CARD') || accounts[0];
    setAccountId(candidate.id);
  }, [accounts, accountId, initialToAccountId]);

  const { frequent, recentCategoryIds, getAutocompleteMatches } = useTransactionSuggestions(type);
  const matches = useMemo(
    () => (settings.autoSuggestTitles ? getAutocompleteMatches(description, type) : []),
    [settings.autoSuggestTitles, getAutocompleteMatches, description, type]
  );
  const [typing, setTyping] = useState(false);

  const smartEnabled = settings.autoSuggestTitles && type !== 'TRANSFER';
  const { data: smart } = useSmartCategories(
    smartEnabled ? description : '',
    type === 'INCOME' ? 'INCOME' : 'EXPENSE',
    smartEnabled
  );
  const topSmart = smart?.suggestions?.[0];

  useEffect(() => {
    if (smartEnabled && !manualCategory && topSmart && description.trim().length >= 3) {
      setCategoryId(topSmart.categoryId);
      setSubcategoryId(topSmart.subcategoryId || '');
    }
  }, [smartEnabled, manualCategory, topSmart, description]);

  const { budgets } = useBudget(date.getFullYear(), date.getMonth() + 1);
  const budgetAlert = useMemo(() => {
    if (type !== 'EXPENSE' || !categoryId || !budgets?.length) return null;
    const budget: any = budgets.find((b: any) =>
      (b.include_categories || b.includeCategories || []).some(
        (id: string) => id === categoryId || id === subcategoryId
      )
    );
    if (!budget) return null;
    const limit = Number(budget.amount);
    const total = Number(budget.stats?.spent || budget.spent || 0) + Number(amount || 0);
    if (limit <= 0 || total / limit < 0.85) return null;
    return `${total > limit ? 'Excederás' : 'Casi al límite'}: "${budget.name}" ${symbol}${total.toFixed(2)} de ${symbol}${limit.toFixed(2)}`;
  }, [type, categoryId, subcategoryId, budgets, amount, symbol]);

  const changeType = (next: TxType) => {
    triggerHaptic('selection');
    setType(next);
    if (next === 'TRANSFER') {
      if (!toAccountId || toAccountId === accountId) {
        setToAccountId(accounts.find((a) => a.id !== accountId)?.id || '');
      }
    } else if (category?.type && category.type !== next) {
      setCategoryId('');
      setSubcategoryId('');
    }
  };

  const selectAccount = (id: string) => {
    setAccountId(id);
    if (id === toAccountId) setToAccountId('');
  };

  /** Rellena el formulario con lo dictado o escaneado: el usuario revisa y guarda. */
  const applyDraft = (
    draft: { type: 'EXPENSE' | 'INCOME'; amount: number; currency: string; description: string; date: string | null },
    source: string,
    time?: string | null
  ) => {
    triggerHaptic('success');
    changeType(draft.type);
    setAmount(String(draft.amount));
    setDescription(draft.description);
    setManualCategory(false);
    setCategoryId('');
    setSubcategoryId('');
    if (draft.date || time) {
      const now = new Date();
      const day =
        draft.date ||
        `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const next = new Date(`${day}T${time ? `${time}:00` : '12:00:00'}`);
      // Hoy sin hora se queda en "ahora"
      if (!Number.isNaN(next.getTime()) && (time || next.toDateString() !== new Date().toDateString())) setDate(next);
    }
    if (account && account.currencyCode !== draft.currency) {
      const match = accounts.find((a) => a.currencyCode === draft.currency);
      if (match) setAccountId(match.id);
      else showAppToast.warning({ title: `No tienes una cuenta en ${draft.currency}`, description: 'Revisa el monto.' });
    }
    setCaptureSource(source);
    scrollRef.current?.scrollTo({ y: 300, animated: true });
  };

  const handleDictated = (draft: DictatedDraft, transcript: string) => {
    applyDraft(draft, transcript ? `Escuché: “${transcript}”` : 'Dictado', draft.time);
    if (draft.accountId && accounts.some((a) => a.id === draft.accountId)) setAccountId(draft.accountId);
    const found = categories.find(
      (c: any) => c.name?.toLowerCase() === draft.categoryName?.toLowerCase() && (!c.type || c.type === draft.type)
    );
    if (found) {
      setCategoryId(found.id);
      setManualCategory(true);
    }
  };

  const uploadToDrive = async (file: { uri: string; mime: string; name: string }) => {
    setUploading(true);
    try {
      const form = new FormData();
      if (Platform.OS === 'web') {
        form.append('file', await (await fetch(file.uri)).blob(), file.name);
      } else {
        form.append('file', { uri: file.uri, type: file.mime, name: file.name } as any);
      }
      const uploaded = await apiUploadFormData<any>('/api/google-drive/upload', form);
      setAttachmentUrl(uploaded?.webViewLink || uploaded?.url || '');
      showAppToast.success({ title: 'Comprobante adjuntado' });
    } catch (err: any) {
      showAppToast.warning({
        title: 'No se pudo subir el comprobante',
        description: err?.message || 'Conecta Google Drive en Ajustes → Datos.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleScanned = (receipt: ScannedReceipt) => {
    applyDraft(receipt, 'Leído de tu comprobante', receipt.time);
    setNotes(receipt.notes);
    setScannedMeta({
      operationNumber: receipt.operationNumber,
      documentNumber: receipt.receiptNumber || receipt.operationNumber,
      supplier: receipt.supplier,
      walletApp: receipt.walletApp,
      receiptType: receipt.receiptType,
    });
    if (receipt.duplicateReason) {
      showAppToast.warning({ title: 'Posible duplicado', description: receipt.duplicateReason });
    }
    if (settings.saveScannedReceiptsToDrive) void uploadToDrive(receipt.image);
  };

  const attachFile = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['image/*', 'application/pdf'],
      copyToCacheDirectory: true,
    });
    const file = res.canceled ? null : res.assets?.[0];
    if (file) {
      await uploadToDrive({
        uri: file.uri,
        mime: file.mimeType || 'application/octet-stream',
        name: file.name || 'comprobante',
      });
    }
  };

  const addTag = async () => {
    const name = newTag.trim();
    if (!name) return;
    try {
      await createTag.mutateAsync({ name });
      setTags((prev) => (prev.includes(name) ? prev : [...prev, name]));
      setNewTag('');
    } catch {
      // el hook ya avisa del error
    }
  };

  const resetForNext = () => {
    setAmount('');
    setDescription('');
    setNotes('');
    setTags([]);
    setAttachmentUrl('');
    setScannedMeta(null);
    setCaptureSource('');
    setManualCategory(false);
  };

  const save = async (createAnother = false) => {
    const value = parseFloat(amount);
    const title = description.trim();
    const warn = (message: string) => showAppToast.warning({ title: message });
    if (!value || value <= 0) return warn('Ingresa un monto mayor a 0');
    if (!title) return warn('Escribe en qué fue');
    if (!accountId) return warn('Selecciona una cuenta');
    if (type === 'TRANSFER' && (!toAccountId || toAccountId === accountId)) {
      return warn('Selecciona una cuenta de destino distinta');
    }
    if (type !== 'TRANSFER' && !categoryId) return warn('Selecciona una categoría');

    const repeats = mode === 'SUBSCRIPTION' || mode === 'RECURRING';
    let recurrenceEndDate: string | null = null;
    if (repeats && limitMode === 'UNTIL_DATE') {
      recurrenceEndDate = endDate.toISOString().slice(0, 10);
    } else if (repeats && limitMode === 'COUNT' && count > 1) {
      const end = new Date(date);
      const steps = Math.max(1, interval) * (count - 1);
      if (recurrence === 'DAILY') end.setDate(end.getDate() + steps);
      else if (recurrence === 'WEEKLY') end.setDate(end.getDate() + steps * 7);
      else if (recurrence === 'YEARLY') end.setFullYear(end.getFullYear() + steps);
      else end.setMonth(end.getMonth() + steps);
      recurrenceEndDate = end.toISOString().slice(0, 10);
    }
    const paymentState = mode === 'UPCOMING' ? 'PENDING' : repeats ? payState : 'PAID_TODAY';

    const payload: any = {
      type,
      accountId,
      amount: value,
      currency: account?.currencyCode || settings.currencyCode || 'PEN',
      date: date.toISOString(),
      description: title,
      notes: notes.trim() || undefined,
      tags,
      attachmentUrl: attachmentUrl || undefined,
      categoryId: type === 'TRANSFER' ? undefined : categoryId,
      subcategoryId: type === 'TRANSFER' ? undefined : subcategoryId || undefined,
      transferToAccountId: type === 'TRANSFER' ? toAccountId : undefined,
      recurrenceEndDate,
      metadata: {
        mode,
        // Empresa si ya lo era, si sale de una cuenta de empresa o si se está viendo la empresa
        profileScope:
          meta.profileScope ??
          ((account as any)?.profileScope === 'BUSINESS' || (!initialData && settings.activeScope === 'BUSINESS')
            ? 'BUSINESS'
            : undefined),
        scheduledType: autoPay ? 'AUTO' : 'MANUAL',
        isAutoExecute: autoPay,
        recurrence,
        recurrenceInterval: Math.max(1, interval),
        recurrenceUnit:
          recurrence === 'DAILY' ? 'days' : recurrence === 'WEEKLY' ? 'weeks' : recurrence === 'YEARLY' ? 'years' : 'months',
        initialPaymentState: paymentState,
        dueDate: date.toISOString().slice(0, 10),
        recurrenceLimitMode: limitMode,
        recurrenceEndDate,
        recurrenceCount: count || null,
        reminderDays,
        ...(scannedMeta || {}),
      },
    };

    setSaving(true);
    try {
      if (initialData) {
        await updateTransaction.mutateAsync({ id: initialData.id, ...payload });
        safeGoBack(router, '/(tabs)');
        return;
      }
      const saved: any = await createTransaction.mutateAsync(payload);
      const offline = Boolean(saved?.queuedOffline);

      if (!offline && payload.categoryId) {
        learnCategory.mutate({
          description: title,
          categoryId: payload.categoryId,
          subcategoryId: payload.subcategoryId,
        });
      }
      if (!offline && type === 'INCOME' && settings.payYourselfFirstEnabled && payFirst && payFirstGoal) {
        const reserve = Math.round(value * settings.payYourselfFirstPct) / 100;
        if (reserve > 0) {
          try {
            await apiPost('/api/savings-goals/contribute', {
              goalId: payFirstGoal.id,
              amount: reserve,
              notes: `Págate primero (${settings.payYourselfFirstPct}% de ${title})`,
            });
            invalidateFinancialGraph(queryClient);
          } catch {
            showAppToast.warning({ title: 'Ingreso guardado, pero no se apartó el ahorro' });
          }
        }
      }
      if (!offline) showAppToast.success({ title: 'Movimiento guardado' });

      if (createAnother) {
        resetForNext();
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      } else if (!offline && type === 'INCOME' && openAssistant) {
        router.replace(`/savings-goals?extraIncome=${value}&label=${encodeURIComponent(title)}` as any);
      } else {
        safeGoBack(router, '/(tabs)');
      }
    } catch {
      // la mutación ya muestra el error
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = {
    height: 50,
    borderRadius: 25,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.muted,
    color: theme.text,
    fontFamily: theme.font('700'),
    fontSize: 14,
  } as const;
  const hint = { color: theme.textMuted, fontFamily: theme.font('600'), fontSize: 12 } as const;
  const row = { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } as const;

  const accountChips = (selected: string, onSelect: (id: string) => void, exclude?: string) => (
    <View style={row}>
      {accounts
        .filter((a) => a.id !== exclude)
        .map((a) => (
          <Chip
            key={a.id}
            label={formatAccountPillName(a.name, a.currencyCode)}
            selected={selected === a.id}
            onPress={() => onSelect(a.id)}
          />
        ))}
    </View>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
      style={{ flex: 1, backgroundColor: theme.bg }}
    >
      <ScreenHeader
        title={initialData ? 'Editar movimiento' : 'Nuevo movimiento'}
        right={
          initialData ? (
            <IconButton label="Eliminar movimiento" onPress={() => setDeleteOpen(true)}>
              <Trash2 size={18} color={theme.expense} />
            </IconButton>
          ) : null
        }
      />

      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24, gap: 12 }}
      >
        {!initialData ? (
          <>
            <CaptureHub
              onDictated={handleDictated}
              onScanned={handleScanned}
              autoStartVoice={autoStartVoice}
              autoStartScan={autoStartScan}
            />
            <Label style={{ textAlign: 'center' }}>o escríbelo</Label>
          </>
        ) : null}

        <Card style={captureSource && amount ? { borderColor: theme.brand, borderWidth: 2 } : undefined}>
          {captureSource && amount ? (
            <View style={{ flexDirection: 'row', gap: 8, backgroundColor: theme.brandSoft, borderRadius: 18, padding: 12 }}>
              <Sparkles size={16} color={theme.brand} />
              <Text style={{ flex: 1, color: theme.brand, fontFamily: theme.font('700'), fontSize: 12 }}>
                {captureSource}. Revisa los datos y guarda.
              </Text>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 4, backgroundColor: theme.muted, borderRadius: 999, padding: 4 }}>
            {(
              [
                { id: 'EXPENSE', label: 'Gasto' },
                { id: 'INCOME', label: 'Ingreso' },
                { id: 'TRANSFER', label: 'Transferir' },
              ] as const
            ).map((tab) => (
              <Pressable
                key={tab.id}
                accessibilityRole="button"
                accessibilityState={{ selected: type === tab.id }}
                onPress={() => changeType(tab.id)}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  paddingVertical: 9,
                  borderRadius: 999,
                  backgroundColor: type === tab.id ? theme.brand : 'transparent',
                }}
              >
                <Text style={{ color: type === tab.id ? '#FFFFFF' : theme.textMuted, fontFamily: theme.font('800'), fontSize: 13 }}>
                  {tab.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Text style={{ color: theme.textMuted, fontFamily: theme.font('800'), fontSize: 22 }}>{symbol}</Text>
            <TextInput
              accessibilityLabel="Monto"
              value={amount}
              onChangeText={(v) => setAmount(v.replace(',', '.').replace(/[^0-9.]/g, ''))}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={theme.textMuted}
              style={{
                minWidth: 140,
                maxWidth: '65%',
                textAlign: 'center',
                color: type === 'INCOME' ? theme.income : theme.text,
                fontFamily: theme.font('800'),
                fontSize: 46,
                padding: 0,
              }}
            />
            <IconButton label="Abrir calculadora" onPress={() => setCalcOpen(true)}>
              <Calculator size={18} color={theme.textMuted} />
            </IconButton>
          </View>

          <TextInput
            accessibilityLabel="Descripción"
            value={description}
            onChangeText={(v) => {
              setDescription(v);
              setTyping(true);
              if (!v.trim()) setManualCategory(false);
            }}
            onBlur={() => setTimeout(() => setTyping(false), 150)}
            placeholder="¿En qué fue? (almuerzo, Uber, sueldo...)"
            placeholderTextColor={theme.textMuted}
            style={inputStyle}
          />

          {typing && matches.length > 0 ? (
            <View style={row}>
              {matches.slice(0, 4).map((m: any) => (
                <Chip
                  key={m.id}
                  label={m.description}
                  onPress={() => {
                    setDescription(m.description);
                    if (m.categoryId && type !== 'TRANSFER') {
                      setCategoryId(m.categoryId);
                      setSubcategoryId(m.subcategoryId || '');
                      setManualCategory(true);
                    }
                    setTyping(false);
                  }}
                />
              ))}
            </View>
          ) : !initialData && !description.trim() && frequent.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {frequent.slice(0, 6).map((f: any) => (
                <Chip
                  key={f.id}
                  label={f.lastAmount > 0 ? `${f.description} · ${f.lastAmount.toFixed(0)}` : f.description}
                  onPress={() => {
                    setDescription(f.description);
                    if (f.lastAmount > 0 && !amount) setAmount(String(f.lastAmount));
                    if (f.categoryId && type !== 'TRANSFER') {
                      setCategoryId(f.categoryId);
                      setSubcategoryId(f.subcategoryId || '');
                      setManualCategory(true);
                    }
                  }}
                />
              ))}
            </ScrollView>
          ) : null}

          {type !== 'TRANSFER' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setCategoryOpen(true)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                height: 56,
                borderRadius: 28,
                borderWidth: 1,
                borderColor: theme.border,
                paddingLeft: 8,
                paddingRight: 16,
              }}
            >
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: category?.color || theme.brand,
                }}
              >
                <CategoryIcon name={subcategory?.icon || category?.icon || 'circle-help'} size={20} />
              </View>
              <Text numberOfLines={1} style={{ flex: 1, color: theme.text, fontFamily: theme.font('800'), fontSize: 14 }}>
                {category ? [category.name, subcategory?.name].filter(Boolean).join(' · ') : 'Elegir categoría'}
              </Text>
              <ChevronRight size={18} color={theme.textMuted} />
            </Pressable>
          ) : null}

          {budgetAlert ? (
            <View style={{ flexDirection: 'row', gap: 8, backgroundColor: theme.warningSoft, borderRadius: 18, padding: 12 }}>
              <AlertTriangle size={16} color={theme.warning} />
              <Text style={{ flex: 1, color: theme.text, fontFamily: theme.font('700'), fontSize: 12 }}>{budgetAlert}</Text>
            </View>
          ) : null}

          {accounts.length === 0 ? (
            <PillButton label="Primero crea una cuenta" variant="soft" onPress={() => router.push('/(tabs)/accounts' as any)} />
          ) : (
            <View style={{ gap: 8 }}>
              <Label>{type === 'INCOME' ? 'Entra a' : 'Sale de'}</Label>
              {accountChips(accountId, selectAccount)}
              {account ? (
                <Text style={hint}>
                  Saldo {formatMoney(Number(account.currentBalance ?? 0), account.currencyCode)}
                </Text>
              ) : null}
            </View>
          )}

          {type === 'TRANSFER' && accounts.length > 0 ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Label>Entra a</Label>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (!toAccountId) return;
                    setAccountId(toAccountId);
                    setToAccountId(accountId);
                  }}
                  style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}
                >
                  <ArrowUpDown size={14} color={theme.brand} />
                  <Text style={{ color: theme.brand, fontFamily: theme.font('800'), fontSize: 12 }}>Invertir</Text>
                </Pressable>
              </View>
              {accountChips(toAccountId, setToAccountId, accountId)}
              {destination && account && destination.currencyCode !== account.currencyCode ? (
                <Text style={hint}>
                  {account.currencyCode} → {destination.currencyCode}: se aplicará la tasa vigente.
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <PremiumDatePicker label="Fecha" value={date} onChange={setDate} />
            </View>
            <View style={{ flex: 1 }}>
              <PremiumTimePicker label="Hora" value={date} onChange={setDate} />
            </View>
          </View>

          {type === 'INCOME' && !initialData && Number(amount) > 0 && settings.payYourselfFirstEnabled && payFirstGoal ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ flex: 1, color: theme.text, fontFamily: theme.font('700'), fontSize: 12.5 }}>
                Apartar {settings.payYourselfFirstPct}% para “{payFirstGoal.name}”
              </Text>
              <Switch value={payFirst} onValueChange={setPayFirst} trackColor={{ true: theme.brand }} />
            </View>
          ) : null}
          {type === 'INCOME' && !initialData && isExtraIncomeKeyword(description) ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ flex: 1, color: theme.text, fontFamily: theme.font('700'), fontSize: 12.5 }}>
                Repartir este ingreso extra al guardar
              </Text>
              <Switch value={openAssistant} onValueChange={setOpenAssistant} trackColor={{ true: theme.brand }} />
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: moreOpen }}
            onPress={() => setShowMore((v) => !v)}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Text style={{ flex: 1, color: theme.brand, fontFamily: theme.font('800'), fontSize: 12.5 }}>
              Más opciones: repetir, notas, etiquetas, adjunto
            </Text>
            <ChevronDown size={18} color={theme.brand} style={{ transform: [{ rotate: moreOpen ? '180deg' : '0deg' }] }} />
          </Pressable>

          {moreOpen ? (
            <View style={{ gap: 14, borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 14 }}>
              <Label>Cuándo se cobra</Label>
              <View style={row}>
                {MODES.map((m) => (
                  <Chip
                    key={m.id}
                    label={m.label}
                    selected={mode === m.id}
                    onPress={() => {
                      setMode(m.id);
                      const repeats = m.id === 'SUBSCRIPTION' || m.id === 'RECURRING';
                      setRecurrence(repeats ? (recurrence === 'NONE' ? 'MONTHLY' : recurrence) : 'NONE');
                      setPayState(m.id === 'DEFAULT' ? 'PAID_TODAY' : 'PENDING');
                    }}
                  />
                ))}
              </View>
              <Text style={hint}>{MODES.find((m) => m.id === mode)?.help}</Text>

              {mode === 'SUBSCRIPTION' || mode === 'RECURRING' ? (
                <>
                  <View style={row}>
                    <Chip label="Pendiente de pago" selected={payState === 'PENDING'} onPress={() => setPayState('PENDING')} />
                    <Chip label="Ya pagado hoy" selected={payState === 'PAID_TODAY'} onPress={() => setPayState('PAID_TODAY')} />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ color: theme.text, fontFamily: theme.font('700'), fontSize: 13 }}>Repetir cada</Text>
                    <TextInput
                      accessibilityLabel="Intervalo"
                      value={String(interval)}
                      keyboardType="number-pad"
                      onChangeText={(v) => setIntervalValue(Math.max(1, Math.min(99, Number(v) || 1)))}
                      style={[inputStyle, { width: 74, textAlign: 'center' }]}
                    />
                  </View>
                  <View style={row}>
                    {UNITS.map((u) => (
                      <Chip key={u.id} label={u.label} selected={recurrence === u.id} onPress={() => setRecurrence(u.id)} />
                    ))}
                  </View>
                  <View style={row}>
                    <Chip label="Para siempre" selected={limitMode === 'FOREVER'} onPress={() => setLimitMode('FOREVER')} />
                    <Chip label="Hasta una fecha" selected={limitMode === 'UNTIL_DATE'} onPress={() => setLimitMode('UNTIL_DATE')} />
                    <Chip label="Por N cobros" selected={limitMode === 'COUNT'} onPress={() => setLimitMode('COUNT')} />
                  </View>
                  {limitMode === 'UNTIL_DATE' ? (
                    <PremiumDatePicker label="Termina" value={endDate} onChange={setEndDate} />
                  ) : null}
                  {limitMode === 'COUNT' ? (
                    <TextInput
                      accessibilityLabel="Número de cobros"
                      value={String(count)}
                      keyboardType="number-pad"
                      onChangeText={(v) => setCount(Math.min(240, Number(v) || 0))}
                      style={inputStyle}
                    />
                  ) : null}
                </>
              ) : null}

              {mode !== 'DEFAULT' ? (
                <>
                  <Label>Avisarme</Label>
                  <View style={row}>
                    {[0, 1, 3, 7].map((days) => (
                      <Chip
                        key={days}
                        label={days === 0 ? 'Mismo día' : `${days}d antes`}
                        selected={reminderDays === days}
                        onPress={() => setReminderDays(days)}
                      />
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text style={{ flex: 1, color: theme.text, fontFamily: theme.font('700'), fontSize: 12.5 }}>
                      Pagar automáticamente al vencer
                    </Text>
                    <Switch value={autoPay} onValueChange={setAutoPay} trackColor={{ true: theme.brand }} />
                  </View>
                </>
              ) : null}

              <TextInput
                accessibilityLabel="Notas"
                value={notes}
                onChangeText={setNotes}
                placeholder="Notas opcionales"
                placeholderTextColor={theme.textMuted}
                style={inputStyle}
              />

              <Label>Etiquetas</Label>
              {userTags.length > 0 ? (
                <View style={row}>
                  {userTags.map((t: any) => (
                    <Chip
                      key={t.id}
                      label={t.name}
                      selected={tags.includes(t.name)}
                      onPress={() =>
                        setTags((prev) => (prev.includes(t.name) ? prev.filter((x) => x !== t.name) : [...prev, t.name]))
                      }
                    />
                  ))}
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  accessibilityLabel="Nueva etiqueta"
                  value={newTag}
                  onChangeText={setNewTag}
                  onSubmitEditing={() => void addTag()}
                  placeholder="Nueva etiqueta"
                  placeholderTextColor={theme.textMuted}
                  style={[inputStyle, { flex: 1 }]}
                />
                <IconButton label="Agregar etiqueta" onPress={() => void addTag()}>
                  <Plus size={18} color={theme.brand} />
                </IconButton>
              </View>

              {settings.showAttachmentsButton ? (
                <PillButton
                  variant="outline"
                  loading={uploading}
                  label={attachmentUrl ? 'Comprobante adjunto · tocar para quitar' : 'Adjuntar comprobante'}
                  icon={<Paperclip size={16} color={attachmentUrl ? theme.income : theme.brand} />}
                  onPress={() => (attachmentUrl ? setAttachmentUrl('') : void attachFile())}
                />
              ) : null}
            </View>
          ) : null}
        </Card>
      </ScrollView>

      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          paddingHorizontal: 14,
          paddingTop: 10,
          paddingBottom: Math.max(insets.bottom, 12),
          backgroundColor: theme.card,
          borderTopWidth: 1,
          borderTopColor: theme.border,
        }}
      >
        {!initialData ? (
          <PillButton
            label="Guardar y otro"
            variant="outline"
            disabled={saving}
            icon={<Plus size={16} color={theme.text} />}
            onPress={() => void save(true)}
          />
        ) : null}
        <PillButton
          label={
            initialData
              ? 'Guardar cambios'
              : `Guardar ${type === 'INCOME' ? 'ingreso' : type === 'TRANSFER' ? 'transferencia' : 'gasto'}`
          }
          style={{ flex: 1 }}
          loading={saving}
          disabled={uploading}
          icon={<Check size={18} color="#FFFFFF" />}
          onPress={() => void save(false)}
        />
      </View>

      <PremiumCategoryPicker
        open={categoryOpen}
        onClose={() => setCategoryOpen(false)}
        categories={categories}
        selectedCategoryId={categoryId}
        selectedSubcategoryId={subcategoryId}
        recentCategoryIds={recentCategoryIds}
        type={type === 'INCOME' ? 'INCOME' : 'EXPENSE'}
        onSelect={(id: string, sub?: string) => {
          setCategoryId(id);
          setSubcategoryId(sub || '');
          setManualCategory(true);
        }}
      />

      <PremiumBottomSheet open={calcOpen} onClose={() => setCalcOpen(false)} title="Calculadora">
        <PremiumCalculator
          initialValue={amount || '0'}
          currencySymbol={symbol}
          accentColor={theme.brand}
          onConfirm={(value) => {
            setAmount(value);
            setCalcOpen(false);
          }}
        />
      </PremiumBottomSheet>

      <ConfirmAlertModal
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        variant="danger"
        title="¿Eliminar movimiento?"
        description="No se puede deshacer. El saldo de tus cuentas se ajustará."
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (!(await attempt(deleteTransaction.mutateAsync(initialData.id)))) return;
          safeGoBack(router, '/(tabs)');
        }}
      />
    </KeyboardAvoidingView>
  );
}
