import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Camera, Check, Mail, MessageCircle, Mic } from 'lucide-react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { REGIONS, detectDeviceRegion, getRegionByCountry } from '@/lib/regions';
import { getCurrencyName, getCurrencySymbol } from '@/lib/currencies';
import { apiPatch, apiPost } from '@/lib/api-client';
import { useSettingsStore } from '@/stores/settings-store';
import { useUser } from '@/hooks/useUser';
import { useFormat } from '@/hooks/useFormat';
import { showAppToast } from '@/stores/toast-store';
import { PremiumButton } from '@/components/ui/PremiumButton';
import { GradientFill } from '@/components/ui/kit';
import { alphaHex } from '@/lib/color-math';
import { triggerHaptic } from '@/lib/haptics';
import {
  CAPTURE_WAYS,
  GOALS,
  HABITS,
  SAVE_SHARE,
  buildSetup,
  habitMessage,
  matchCountries,
  monthlyFor,
  suggestBudget,
  type GoalKind,
  type Habit,
} from '@/lib/onboarding';

const WAY_ICONS = { email: Mail, voice: Mic, scan: Camera, chat: MessageCircle };
const TITLES = ['¿Has usado apps de finanzas antes?', 'Cuéntanos de ti', '¿Tienes una meta?', '¿Quieres un límite de gasto?'];

/** Bienvenida: unas preguntas y queda listo el perfil, una meta y un presupuesto. Igual que en la web. */
export function OnboardingWizardModal({ visible }: { visible: boolean }) {
  const theme = useAppTheme();
  const { mutateProfile } = useUser();
  const { formatMaskedMoney } = useFormat();
  const store = useSettingsStore();
  const [step, setStep] = useState(0);
  const [habit, setHabit] = useState<Habit | null>(null);
  // El país del teléfono manda: un dato viejo del perfil no debe imponer otra moneda
  const [country, setCountry] = useState(() => detectDeviceRegion().code || store.countryCode || 'PE');
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [income, setIncome] = useState('');
  const [goal, setGoal] = useState<GoalKind>('EMERGENCY');
  const [goalAmount, setGoalAmount] = useState('');
  const [goalMonths, setGoalMonths] = useState(12);
  const [wantsBudget, setWantsBudget] = useState(true);
  const [budget, setBudget] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const region = getRegionByCountry(country);
  const currency = region.currencyCode;
  const countries = matchCountries(REGIONS, query);
  const num = (v: string) => Number(v.replace(/,/g, '.')) || 0;
  const incomeValue = num(income);
  const suggestion = suggestBudget(incomeValue);
  const budgetValue = budget !== null ? num(budget) : suggestion?.amount || 0;
  const goalValue = num(goalAmount);
  const canContinue =
    step === 0 ? habit !== null : step === 2 ? goal === 'NONE' || goalValue > 0 : step === 3 ? !wantsBudget || budgetValue > 0 : true;

  const finish = async () => {
    setSaving(true);
    try {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: region.timezone }).format(new Date());
      const setup = buildSetup(
        {
          habit,
          country: region.code,
          currency,
          timezone: region.timezone,
          income: incomeValue,
          goal,
          goalAmount: goalValue,
          goalMonths,
          wantsBudget,
          budgetAmount: budgetValue,
        },
        today
      );
      await apiPatch('/api/user/preferences', setup.preferences);
      store.setCountryCode(region.code);
      store.setCurrencyCode(currency);
      store.setTimezone(region.timezone);
      store.setNumberFormat(region.numberFormat);
      // Presupuesto y meta son opcionales: si fallan, el perfil igual queda listo
      const extras = await Promise.allSettled([
        setup.budget ? apiPost('/api/budgets', setup.budget) : null,
        setup.goal ? apiPost('/api/savings-goals', setup.goal) : null,
      ]);
      if (extras.some((r) => r.status === 'rejected')) {
        showAppToast.info({ title: 'Tu perfil quedó listo', description: 'El presupuesto o la meta puedes crearlos luego.' });
      } else {
        showAppToast.success({ title: 'Todo listo', description: 'Cuéntale a Kolqi tu primer gasto.' });
      }
      await mutateProfile();
    } catch (err: any) {
      showAppToast.error({ title: 'No se pudo guardar', description: err?.message });
    } finally {
      setSaving(false);
    }
  };

  const label = { color: theme.textSecondary, fontFamily: theme.font('700'), fontSize: theme.sp(12) };
  const strong = { color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(14) };
  const muted = { color: theme.textMuted, fontFamily: theme.font('500'), fontSize: theme.sp(11.5) };
  const input = [styles.input, { backgroundColor: theme.muted, borderColor: theme.border, color: theme.text, fontFamily: theme.font('800') }];
  const pill = (active: boolean) => [styles.pill, { backgroundColor: active ? theme.brand : theme.muted }];
  const pillText = (active: boolean) => ({ color: active ? '#FFFFFF' : theme.text, fontFamily: theme.font('700'), fontSize: theme.sp(12.5) });

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.card }]}>
          <View style={styles.steps}>
            {TITLES.map((title, index) => (
              <View key={title} style={[styles.stepBar, { backgroundColor: index <= step ? theme.brand : theme.muted }]} />
            ))}
          </View>
          <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(21) }}>{TITLES[step]}</Text>

          {/* key: cada paso empieza arriba, no donde quedó el anterior */}
          <ScrollView key={step} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 4 }}>
            {step === 0 ? (
              <>
                {HABITS.map((option) => {
                  const active = habit === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        triggerHaptic('selection');
                        setHabit(option.id);
                      }}
                      style={[styles.option, { borderColor: active ? theme.brand : theme.border, backgroundColor: active ? theme.brandSoft : theme.card }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={strong}>{option.title}</Text>
                        <Text style={muted}>{option.detail}</Text>
                      </View>
                      {active ? <Check size={18} color={theme.brand} /> : null}
                    </Pressable>
                  );
                })}
                {habit ? (
                  <View style={styles.promise}>
                    <GradientFill colors={theme.brandGradient} />
                    <View style={{ zIndex: 1, gap: 10 }}>
                      <Text style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: theme.sp(13.5) }}>
                        {habitMessage(habit)}
                      </Text>
                      <View style={styles.ways}>
                        {CAPTURE_WAYS.map((way) => {
                          const Icon = WAY_ICONS[way.id];
                          return (
                            <View key={way.id} style={styles.way}>
                              <Icon size={15} color="#FFFFFF" />
                              <Text style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: theme.sp(12) }}>{way.title}</Text>
                              <Text style={{ color: 'rgba(255,255,255,0.82)', fontFamily: theme.font('500'), fontSize: theme.sp(10.5) }}>
                                {way.detail}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  </View>
                ) : null}
              </>
            ) : null}

            {step === 1 ? (
              <>
                <Text style={label}>¿Dónde vives?</Text>
                {/* Un solo selector: el país define la moneda, no hay que elegirla aparte */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`País: ${region.name}. Cambiar`}
                  onPress={() => {
                    setPicking(!picking);
                    setQuery('');
                  }}
                  style={[styles.option, { borderColor: picking ? theme.brand : theme.border, backgroundColor: theme.card }]}
                >
                  <View style={[styles.codeBadge, { backgroundColor: theme.brand }]}>
                    <Text style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: 13 }}>{region.code}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={strong}>{region.name}</Text>
                    <Text style={muted}>
                      {getCurrencyName(currency)} ({getCurrencySymbol(currency)})
                    </Text>
                  </View>
                  <Text style={{ color: theme.brand, fontFamily: theme.font('800'), fontSize: theme.sp(12.5) }}>
                    {picking ? 'Cerrar' : 'Cambiar'}
                  </Text>
                </Pressable>
                {picking ? (
                  <View style={[styles.picker, { borderColor: theme.border }]}>
                    <TextInput
                      accessibilityLabel="Buscar país"
                      value={query}
                      onChangeText={setQuery}
                      placeholder="Buscar país"
                      placeholderTextColor={theme.textMuted}
                      style={[styles.search, { backgroundColor: theme.muted, color: theme.text, fontFamily: theme.font('600') }]}
                    />
                    {countries.map((r) => (
                      <Pressable
                        key={r.code}
                        accessibilityRole="button"
                        onPress={() => {
                          triggerHaptic('selection');
                          setCountry(r.code);
                          setPicking(false);
                        }}
                        style={[styles.countryRow, { backgroundColor: r.code === country ? theme.brandSoft : 'transparent' }]}
                      >
                        <View style={[styles.codeBadge, styles.codeBadgeSmall, { backgroundColor: r.code === country ? theme.brand : theme.muted }]}>
                          <Text style={{ color: r.code === country ? '#FFFFFF' : theme.textSecondary, fontFamily: theme.font('800'), fontSize: 11 }}>
                            {r.code}
                          </Text>
                        </View>
                        <Text style={[strong, { flex: 1, fontSize: theme.sp(13) }]}>{r.name}</Text>
                        <Text style={muted}>{getCurrencySymbol(r.currencyCode)} {r.currencyCode}</Text>
                      </Pressable>
                    ))}
                    {countries.length === 0 ? <Text style={[muted, { padding: 8 }]}>No encontramos ese país.</Text> : null}
                  </View>
                ) : null}
                <Text style={[label, { marginTop: 4 }]}>¿Cuánto ganas al mes? (opcional)</Text>
                <View style={styles.moneyRow}>
                  <Text style={[styles.moneySymbol, { color: theme.textMuted, fontFamily: theme.font('800') }]}>
                    {getCurrencySymbol(currency)}
                  </Text>
                  <TextInput
                    accessibilityLabel={`Ingreso mensual en ${currency}`}
                    value={income}
                    onChangeText={setIncome}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={theme.textMuted}
                    style={[input, { fontSize: 22, flex: 1 }]}
                  />
                </View>
                <Text style={muted}>Solo sirve para sugerirte un presupuesto. No se comparte.</Text>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <View style={styles.wrap}>
                  {GOALS.map((g) => (
                    <Pressable key={g.id} onPress={() => setGoal(g.id)} style={pill(goal === g.id)}>
                      <Text style={pillText(goal === g.id)}>{g.title}</Text>
                    </Pressable>
                  ))}
                </View>
                {goal !== 'NONE' ? (
                  <>
                    <Text style={label}>¿Cuánto necesitas?</Text>
                    <View style={styles.moneyRow}>
                      <Text style={[styles.moneySymbol, { color: theme.textMuted, fontFamily: theme.font('800') }]}>
                        {getCurrencySymbol(currency)}
                      </Text>
                      <TextInput
                        accessibilityLabel={`Monto de la meta en ${currency}`}
                        value={goalAmount}
                        onChangeText={setGoalAmount}
                        keyboardType="decimal-pad"
                        placeholder="0.00"
                        placeholderTextColor={theme.textMuted}
                        style={[input, { fontSize: 20, flex: 1 }]}
                      />
                    </View>
                    <View style={styles.row}>
                      {[6, 12, 24].map((months) => (
                        <Pressable
                          key={months}
                          onPress={() => setGoalMonths(months)}
                          style={[styles.monthBtn, { borderColor: goalMonths === months ? theme.brand : theme.border, backgroundColor: goalMonths === months ? theme.brandSoft : theme.card }]}
                        >
                          <Text style={{ color: goalMonths === months ? theme.brand : theme.textSecondary, fontFamily: theme.font('800'), fontSize: theme.sp(12) }}>
                            En {months} meses
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    {goalValue > 0 ? (
                      <View style={[styles.note, { backgroundColor: theme.muted }]}>
                        <Text style={{ color: theme.text, fontFamily: theme.font('600'), fontSize: theme.sp(12.5) }}>
                          Necesitas apartar {formatMaskedMoney(monthlyFor(goalValue, goalMonths), currency)} al mes.
                        </Text>
                      </View>
                    ) : null}
                  </>
                ) : null}
              </>
            ) : null}

            {step === 3 ? (
              <>
                <View style={[styles.option, { borderColor: theme.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={strong}>Límite mensual de gasto</Text>
                    <Text style={muted}>Te avisamos cuando te acerques</Text>
                  </View>
                  <Switch
                    accessibilityLabel="Límite mensual de gasto"
                    value={wantsBudget}
                    onValueChange={setWantsBudget}
                    trackColor={{ false: theme.border, true: alphaHex(theme.brand, 0.5) }}
                    thumbColor={wantsBudget ? theme.brand : '#FFFFFF'}
                  />
                </View>
                {wantsBudget ? (
                  <>
                    <View style={styles.moneyRow}>
                      <Text style={[styles.moneySymbol, { color: theme.textMuted, fontFamily: theme.font('800') }]}>
                        {getCurrencySymbol(currency)}
                      </Text>
                      <TextInput
                        accessibilityLabel={`Límite del mes en ${currency}`}
                        value={budget ?? (suggestion ? String(suggestion.amount) : '')}
                        onChangeText={setBudget}
                        keyboardType="decimal-pad"
                        placeholder="0.00"
                        placeholderTextColor={theme.textMuted}
                        style={[input, { fontSize: 22, flex: 1 }]}
                      />
                    </View>
                    {suggestion ? (
                      <Text style={muted}>
                        Sugerido: tu ingreso de {formatMaskedMoney(incomeValue, currency)} menos el {SAVE_SHARE * 100}% para ahorrar (
                        {formatMaskedMoney(suggestion.saving, currency)}).
                      </Text>
                    ) : null}
                  </>
                ) : null}
              </>
            ) : null}
          </ScrollView>

          <View style={styles.row}>
            {step > 0 ? (
              <PremiumButton title="Atrás" variant="outline" onPress={() => setStep(step - 1)} style={{ flex: 1 }} />
            ) : null}
            <PremiumButton
              title={step < TITLES.length - 1 ? 'Continuar' : 'Empezar'}
              variant="coral"
              loading={saving}
              disabled={!canContinue}
              onPress={() => {
                triggerHaptic('selection');
                if (step < TITLES.length - 1) setStep(step + 1);
                else void finish();
              }}
              style={{ flex: 1.6 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 16 },
  card: { borderRadius: 28, padding: 20, gap: 14, maxHeight: '92%' },
  steps: { flexDirection: 'row', gap: 6 },
  stepBar: { flex: 1, height: 6, borderRadius: 999 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 2 },
  promise: { borderRadius: 22, overflow: 'hidden', padding: 14 },
  ways: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  way: { width: '48%', backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 14, padding: 10, gap: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999 },
  input: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14, textAlign: 'center', minWidth: 0 },
  row: { flexDirection: 'row', gap: 10 },
  monthBtn: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 16, borderWidth: 2 },
  note: { borderRadius: 16, padding: 12 },
  picker: { borderWidth: 1, borderRadius: 18, padding: 6, gap: 2 },
  search: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 4 },
  countryRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, paddingVertical: 9, borderRadius: 12 },
  moneyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  moneySymbol: { fontSize: 20, minWidth: 28, textAlign: 'center' },
  codeBadge: { width: 40, height: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  codeBadgeSmall: { width: 30, height: 30 },
});
