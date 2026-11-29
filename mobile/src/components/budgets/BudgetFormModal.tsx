import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { CalendarRange, Check, ChevronDown, ChevronUp, Tags, Wallet } from 'lucide-react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { PremiumBottomSheet } from '@/components/ui/PremiumBottomSheet';
import { PremiumButton } from '@/components/ui/PremiumButton';
import { PremiumCurrencyPicker } from '@/components/ui/PremiumCurrencyPicker';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { GradientFill } from '@/components/ui/kit';
import { useCategories } from '@/hooks/useCategories';
import { useAccounts } from '@/hooks/useAccounts';
import { useTags } from '@/hooks/useTags';
import { useBudget } from '@/hooks/useBudget';
import { useFormat } from '@/hooks/useFormat';
import { useSettingsStore } from '@/stores/settings-store';
import { apiGet } from '@/lib/api-client';
import { attempt } from '@/lib/attempt';
import {
  BUDGET_TARGETS,
  amountIdeas,
  dailyAllowance,
  suggestedName,
  targetOf,
  type BudgetTarget,
  type MonthSpent,
} from '@/lib/budget-wizard';
import { alphaHex } from '@/lib/color-math';
import { triggerHaptic } from '@/lib/haptics';
import type { Budget, TransactionFilterMode } from '@/types/budget';

const COLOR_SWATCHES = ['#0032A8', '#FF5000', '#10B981', '#0EA5E9', '#EC4899', '#F59E0B', '#2A5BD0', '#F43F5E'];

const FILTER_MODES: { id: TransactionFilterMode; label: string }[] = [
  { id: 'DEFAULT', label: 'Estándar' },
  { id: 'LOANED', label: 'Prestado' },
  { id: 'ADDED_TO_GOAL', label: 'Ahorro en metas' },
  { id: 'BALANCE_CORRECTION', label: 'Ajustes de saldo' },
];

const TARGET_ICONS = { ALL: CalendarRange, CATEGORY: Tags, ACCOUNT: Wallet };
const TITLES = ['¿Qué quieres controlar?', '¿Cuánto como máximo?', 'Revisa y listo'];

/** Asistente de presupuesto: qué controlar, cuánto y revisar. Sirve también para editar. */
export function BudgetFormModal({
  open,
  onOpenChange,
  initialBudget,
  year,
  month,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialBudget?: Budget | null;
  year: number;
  month: number;
}) {
  const theme = useAppTheme();
  const { formatMaskedMoney } = useFormat();
  const baseCurrency = useSettingsStore((s) => s.currencyCode) || 'PEN';
  const scope = useSettingsStore((s) => s.activeScope);
  const { expense: expenseCategories, income: incomeCategories } = useCategories();
  const { accounts } = useAccounts();
  const { tags } = useTags();
  const { createBudget, updateBudget } = useBudget(year, month);

  const [step, setStep] = useState(0);
  const [target, setTarget] = useState<BudgetTarget>('ALL');
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [accountIds, setAccountIds] = useState<string[]>([]);
  const [currencyCode, setCurrencyCode] = useState(baseCurrency);
  const [amount, setAmount] = useState('');
  const [name, setName] = useState('');
  const [color, setColor] = useState('#0032A8');
  const [autoRenew, setAutoRenew] = useState(true);
  const [dynamic, setDynamic] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [includeTags, setIncludeTags] = useState<string[]>([]);
  const [filterMode, setFilterMode] = useState<TransactionFilterMode>('DEFAULT');
  const [includeLoaned, setIncludeLoaned] = useState(false);
  const [includeGoals, setIncludeGoals] = useState(false);
  const [includeCorrections, setIncludeCorrections] = useState(false);

  useEffect(() => {
    if (!open) return;
    const budget = initialBudget;
    setTarget(budget ? targetOf(budget) : 'ALL');
    setCategoryIds(budget?.includeCategories || []);
    setAccountIds(budget?.accountIds || []);
    setCurrencyCode(budget?.currencyCode || baseCurrency);
    setAmount(budget ? String(budget.amount) : '');
    setName(budget?.name || '');
    setColor(budget?.color || '#0032A8');
    setAutoRenew(budget ? budget.autoRenew !== false : true);
    setDynamic(Boolean(budget?.isDynamic));
    setIncludeTags(budget?.includeTags || []);
    setFilterMode(budget?.transactionFilterMode || 'DEFAULT');
    setIncludeLoaned(Boolean(budget?.includeLoaned));
    setIncludeGoals(Boolean(budget?.includeGoalTransactions));
    setIncludeCorrections(Boolean(budget?.includeBalanceCorrections));
    setShowAdvanced(false);
    // Al editar se va directo al monto
    setStep(budget ? 1 : 0);
  }, [open, initialBudget, baseCurrency]);

  const type = initialBudget?.type || 'EXPENSE';
  const categories: any[] = type === 'EXPENSE' ? expenseCategories : incomeCategories;
  const selectedCategories = target === 'CATEGORY' ? categoryIds : [];
  const selectedAccounts = target === 'ACCOUNT' ? accountIds : [];
  const labels: string[] =
    target === 'CATEGORY'
      ? categories.filter((c) => categoryIds.includes(c.id)).map((c) => c.name)
      : accounts.filter((a) => selectedAccounts.includes(a.id)).map((a) => a.name);
  const finalName = name.trim() || suggestedName(target, labels, currencyCode, scope === 'BUSINESS');
  const value = Number(amount.replace(/,/g, '.')) || 0;
  const isBusy = createBudget.isPending || updateBudget.isPending;

  const history = useQuery({
    queryKey: ['budgets', 'history', year, month, currencyCode, scope, selectedCategories, selectedAccounts],
    queryFn: () => {
      const query = new URLSearchParams({
        year: String(year),
        month: String(month),
        currency: currencyCode,
        profileScope: scope,
        categories: selectedCategories.join(','),
        accounts: selectedAccounts.join(','),
      });
      return apiGet<{ current: MonthSpent; previous: MonthSpent[] }>(`/api/budgets/history?${query.toString()}`);
    },
    enabled: open && step > 0,
  });
  const spent = history.data?.current.spent || 0;
  const previous = history.data?.previous || [];
  const ideas = amountIdeas(previous);
  const bars = history.data ? [...previous].reverse().concat(history.data.current) : [];
  const highest = Math.max(1, value, ...bars.map((item) => item.spent));
  const daily = dailyAllowance(value, spent, year, month);

  const canContinue =
    step === 0
      ? target === 'ALL' || (target === 'CATEGORY' ? categoryIds.length > 0 : accountIds.length > 0)
      : value > 0;

  const toggle = (list: string[], id: string, set: (next: string[]) => void) => {
    triggerHaptic('selection');
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleSave = async () => {
    const payload = {
      name: finalName,
      amount: value,
      type,
      period: 'MONTHLY' as const,
      color,
      currencyCode,
      profileScope: scope,
      budgetYear: year,
      budgetMonth: month,
      budgetScope: target === 'ACCOUNT' ? 'ACCOUNT' : 'GLOBAL',
      accountIds: selectedAccounts,
      includeCategories: selectedCategories,
      excludeCategories: initialBudget?.excludeCategories || [],
      includeTags,
      transactionFilterMode: filterMode,
      includeLoaned,
      includeGoalTransactions: includeGoals,
      includeBalanceCorrections: includeCorrections,
      includeFromOtherBudgets: initialBudget?.includeFromOtherBudgets ?? true,
      excludedBudgetIds: initialBudget?.excludedBudgetIds || [],
      isDynamic: target === 'ALL' && dynamic,
      autoRenew,
    };
    const request = initialBudget?.id
      ? updateBudget.mutateAsync({ id: initialBudget.id, ...payload })
      : createBudget.mutateAsync(payload);
    if (!(await attempt(request))) return;
    onOpenChange(false);
  };

  const strong = { color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(13.5) };
  const muted = { color: theme.textMuted, fontFamily: theme.font('600'), fontSize: theme.sp(11.5) };
  const field = [styles.input, { backgroundColor: theme.muted, borderColor: theme.border, color: theme.text, fontFamily: theme.font('700') }];

  return (
    <PremiumBottomSheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={TITLES[step]}
      subtitle={`${initialBudget ? 'Editando' : 'Presupuesto'} de ${format(new Date(year, month - 1, 1), 'MMMM yyyy', { locale: es })}${scope === 'BUSINESS' ? ' · Empresa' : ''}`}
      footer={
        <View style={styles.footer}>
          <PremiumButton
            title={step === 0 ? 'Cancelar' : 'Atrás'}
            variant="outline"
            onPress={() => (step === 0 ? onOpenChange(false) : setStep(step - 1))}
            style={{ flex: 1 }}
          />
          <PremiumButton
            title={step < 2 ? 'Continuar' : initialBudget ? 'Guardar cambios' : 'Crear presupuesto'}
            variant="coral"
            loading={isBusy}
            disabled={!canContinue}
            onPress={() => {
              if (step < 2) {
                triggerHaptic('selection');
                setStep(step + 1);
              } else void handleSave();
            }}
            style={{ flex: 1.5 }}
          />
        </View>
      }
    >
      <View style={styles.form}>
        <View style={styles.steps}>
          {TITLES.map((title, index) => (
            <View key={title} style={[styles.stepBar, { backgroundColor: index <= step ? theme.brand : theme.muted }]} />
          ))}
        </View>

        {step === 0 ? (
          <>
            {BUDGET_TARGETS.map((option) => {
              const Icon = TARGET_ICONS[option.id];
              const active = target === option.id;
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    triggerHaptic('selection');
                    setTarget(option.id);
                  }}
                  style={[styles.option, { borderColor: active ? theme.brand : theme.border, backgroundColor: active ? theme.brandSoft : theme.card }]}
                >
                  <View style={[styles.optionIcon, { backgroundColor: active ? theme.brand : theme.muted }]}>
                    <Icon size={19} color={active ? '#FFFFFF' : theme.textSecondary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={strong}>{option.title}</Text>
                    <Text style={muted}>{option.detail}</Text>
                  </View>
                  {active ? <Check size={18} color={theme.brand} /> : null}
                </Pressable>
              );
            })}

            {target === 'CATEGORY' ? (
              <View style={styles.grid}>
                {categories.map((category) => {
                  const active = categoryIds.includes(category.id);
                  return (
                    <Pressable
                      key={category.id}
                      accessibilityState={{ selected: active }}
                      onPress={() => toggle(categoryIds, category.id, setCategoryIds)}
                      style={[styles.tile, { backgroundColor: active ? theme.brandSoft : theme.muted, borderColor: active ? theme.brand : 'transparent' }]}
                    >
                      <View style={[styles.tileIcon, { backgroundColor: category.color || theme.brand }]}>
                        <CategoryIcon name={category.icon} size={17} color="#FFFFFF" />
                      </View>
                      <Text numberOfLines={2} style={[muted, { color: theme.text, textAlign: 'center' }]}>
                        {category.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {target === 'ACCOUNT' ? (
              <View style={{ gap: 8 }}>
                {accounts.map((account) => {
                  const active = accountIds.includes(account.id);
                  return (
                    <Pressable
                      key={account.id}
                      accessibilityState={{ selected: active }}
                      onPress={() => toggle(accountIds, account.id, setAccountIds)}
                      style={[styles.option, { borderColor: active ? theme.brand : theme.border, backgroundColor: active ? theme.brandSoft : theme.card }]}
                    >
                      <View style={[styles.dot, { backgroundColor: account.color || theme.brand }]} />
                      <Text numberOfLines={1} style={[strong, { flex: 1 }]}>
                        {account.name}
                      </Text>
                      <Text style={muted}>{account.currencyCode}</Text>
                      {active ? <Check size={16} color={theme.brand} /> : null}
                    </Pressable>
                  );
                })}
                {accounts.length === 0 ? <Text style={muted}>Primero agrega una cuenta.</Text> : null}
              </View>
            ) : null}
          </>
        ) : null}

        {step === 1 ? (
          <>
            <TextInput
              accessibilityLabel="Límite del mes"
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={theme.textMuted}
              style={[field, styles.amount, { fontFamily: theme.font('800') }]}
            />
            <PremiumCurrencyPicker label="Moneda" value={currencyCode} onChange={setCurrencyCode} />

            {history.isLoading ? <Text style={muted}>Revisando lo que gastaste antes…</Text> : null}

            {ideas.length > 0 ? (
              <View style={styles.ideas}>
                {ideas.map((idea) => {
                  const active = value === idea.amount;
                  return (
                    <Pressable
                      key={idea.label}
                      onPress={() => {
                        triggerHaptic('selection');
                        setAmount(String(idea.amount));
                      }}
                      style={[styles.idea, { borderColor: active ? theme.brand : theme.border, backgroundColor: active ? theme.brandSoft : theme.card }]}
                    >
                      <Text style={muted}>{idea.label}</Text>
                      <Text style={strong}>{formatMaskedMoney(idea.amount, currencyCode)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {bars.length > 0 ? (
              <View style={[styles.chart, { backgroundColor: theme.muted }]}>
                <Text style={strong}>Lo que has gastado aquí</Text>
                <View style={styles.bars}>
                  {bars.map((item) => (
                    <View key={`${item.year}-${item.month}`} style={styles.barColumn}>
                      <Text style={[muted, { fontSize: theme.sp(10) }]}>{Math.round(item.spent)}</Text>
                      <View
                        style={{
                          width: 30,
                          height: Math.max(3, (item.spent / highest) * 68),
                          borderRadius: 9,
                          backgroundColor: value > 0 && item.spent > value ? theme.coral : theme.brand,
                        }}
                      />
                      <Text style={[muted, { fontSize: theme.sp(10) }]}>
                        {format(new Date(item.year, item.month - 1, 1), 'MMM', { locale: es })}
                      </Text>
                    </View>
                  ))}
                </View>
                {value > 0 && previous.some((item) => item.spent > value) ? (
                  <Text style={muted}>En naranja, los meses que habrían pasado este límite.</Text>
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}

        {step === 2 ? (
          <>
            <View style={styles.summary}>
              <GradientFill colors={theme.brandGradient} />
              <View style={{ zIndex: 1, gap: 3 }}>
                <Text style={styles.summaryLabel}>Límite del mes</Text>
                <Text style={[styles.summaryValue, { fontFamily: theme.font('800') }]}>
                  {formatMaskedMoney(value, currencyCode)}
                </Text>
                <Text style={styles.summaryLabel}>
                  {spent > value
                    ? `Ya llevas ${formatMaskedMoney(spent, currencyCode)}: está ${formatMaskedMoney(spent - value, currencyCode)} por encima.`
                    : `Llevas ${formatMaskedMoney(spent, currencyCode)}. Puedes gastar ${formatMaskedMoney(daily.perDay, currencyCode)} al día durante ${daily.days} ${daily.days === 1 ? 'día' : 'días'}.`}
                </Text>
              </View>
            </View>

            <View>
              <Text style={[muted, styles.label]}>Nombre</Text>
              <TextInput value={name} onChangeText={setName} placeholder={finalName} placeholderTextColor={theme.textMuted} style={field} />
            </View>

            <View style={styles.swatches}>
              {COLOR_SWATCHES.map((hex) => {
                const active = color.toLowerCase() === hex.toLowerCase();
                return (
                  <Pressable
                    key={hex}
                    accessibilityLabel={`Color ${hex}`}
                    onPress={() => {
                      triggerHaptic('selection');
                      setColor(hex);
                    }}
                    style={[styles.swatch, { backgroundColor: hex, borderColor: active ? theme.text : 'transparent' }]}
                  >
                    {active ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
                  </Pressable>
                );
              })}
            </View>

            <SwitchRow label="Renovar cada mes" detail="Se copia solo al mes siguiente." value={autoRenew} onChange={setAutoRenew} />
            {target === 'ALL' ? (
              <SwitchRow
                label="Presupuesto dinámico"
                detail="Si tienes topes por categoría o cuenta, el total pasa a ser su suma."
                value={dynamic}
                onChange={setDynamic}
              />
            ) : null}

            <Pressable onPress={() => setShowAdvanced((v) => !v)} style={styles.advancedToggle}>
              <Text style={[strong, { color: theme.brand }]}>Opciones avanzadas</Text>
              {showAdvanced ? <ChevronUp size={17} color={theme.brand} /> : <ChevronDown size={17} color={theme.brand} />}
            </Pressable>

            {showAdvanced ? (
              <View style={{ gap: 12 }}>
                <View style={styles.chips}>
                  {FILTER_MODES.map((mode) => (
                    <Pill key={mode.id} label={mode.label} active={filterMode === mode.id} onPress={() => setFilterMode(mode.id)} />
                  ))}
                </View>
                {tags.length > 0 ? (
                  <View>
                    <Text style={[muted, styles.label]}>Solo con estas etiquetas</Text>
                    <View style={styles.chips}>
                      {tags.map((tag) => (
                        <Pill
                          key={tag.id}
                          label={tag.name}
                          active={includeTags.includes(tag.id)}
                          onPress={() => toggle(includeTags, tag.id, setIncludeTags)}
                        />
                      ))}
                    </View>
                  </View>
                ) : null}
                <SwitchRow label="Incluir préstamos" value={includeLoaned} onChange={setIncludeLoaned} />
                <SwitchRow label="Incluir abonos a metas" value={includeGoals} onChange={setIncludeGoals} />
                <SwitchRow label="Incluir ajustes de saldo" value={includeCorrections} onChange={setIncludeCorrections} />
              </View>
            ) : null}

            {initialBudget?.isZbbControlled ? (
              <Text style={muted}>Este presupuesto está vinculado a tu ciclo Base Cero.</Text>
            ) : null}
          </>
        ) : null}
      </View>
    </PremiumBottomSheet>
  );
}

function Pill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityState={{ selected: active }}
      style={[styles.pill, { backgroundColor: active ? theme.brand : theme.muted }]}
    >
      <Text style={{ color: active ? '#FFFFFF' : theme.text, fontFamily: theme.font('700'), fontSize: theme.sp(12) }}>{label}</Text>
    </Pressable>
  );
}

function SwitchRow({
  label,
  detail,
  value,
  onChange,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onChange: (val: boolean) => void;
}) {
  const theme = useAppTheme();
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.text, fontFamily: theme.font('700'), fontSize: theme.sp(13) }}>{label}</Text>
        {detail ? (
          <Text style={{ color: theme.textMuted, fontFamily: theme.font('500'), fontSize: theme.sp(11) }}>{detail}</Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={(v) => {
          triggerHaptic('selection');
          onChange(v);
        }}
        trackColor={{ false: theme.border, true: alphaHex(theme.brand, 0.5) }}
        thumbColor={value ? theme.brand : '#FFFFFF'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 14, paddingBottom: 12 },
  footer: { flexDirection: 'row', gap: 10 },
  steps: { flexDirection: 'row', gap: 6 },
  stepBar: { flex: 1, height: 6, borderRadius: 999 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 18, borderWidth: 2 },
  optionIcon: { width: 42, height: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 12, height: 12, borderRadius: 999 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '31%', alignItems: 'center', gap: 6, paddingVertical: 11, paddingHorizontal: 4, borderRadius: 18, borderWidth: 2 },
  tileIcon: { width: 38, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  label: { marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  amount: { fontSize: 34, textAlign: 'center', paddingVertical: 18, borderRadius: 24 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  idea: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  chart: { borderRadius: 22, padding: 14, gap: 10 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', height: 104 },
  barColumn: { alignItems: 'center', gap: 4 },
  summary: { borderRadius: 24, overflow: 'hidden', padding: 18 },
  summaryLabel: { color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '600' },
  summaryValue: { color: '#FFFFFF', fontSize: 30, fontVariant: ['tabular-nums'] },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 32, height: 32, borderRadius: 999, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  advancedToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
});
