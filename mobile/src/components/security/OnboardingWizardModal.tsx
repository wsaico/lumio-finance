import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Camera, Check, Mail, MessageCircle, Mic } from 'lucide-react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { REGIONS, getRegionByCountry } from '@/lib/regions';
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
  const [country, setCountry] = useState(store.countryCode || 'PE');
  const [income, setIncome] = useState('');
  const [goal, setGoal] = useState<GoalKind>('EMERGENCY');
  const [goalAmount, setGoalAmount] = useState('');
  const [goalMonths, setGoalMonths] = useState(12);
  const [wantsBudget, setWantsBudget] = useState(true);
  const [budget, setBudget] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const region = getRegionByCountry(country);
  const currency = region.currencyCode;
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
        showAppToast.success({ title: 'Todo listo', description: 'Cuéntale a Lumio tu primer gasto.' });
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

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 4 }}>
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
                <View style={styles.wrap}>
                  {REGIONS.map((r) => (
                    <Pressable key={r.code} onPress={() => setCountry(r.code)} style={pill(country === r.code)}>
                      <Text style={pillText(country === r.code)}>{r.name}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={muted}>Tu moneda principal será {currency}. Puedes activar otras después.</Text>
                <Text style={[label, { marginTop: 4 }]}>¿Cuánto ganas al mes? (opcional)</Text>
                <TextInput
                  accessibilityLabel="Ingreso mensual"
                  value={income}
                  onChangeText={setIncome}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={theme.textMuted}
                  style={[input, { fontSize: 22 }]}
                />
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
                    <Text style={label}>¿Cuánto necesitas? ({currency})</Text>
                    <TextInput
                      accessibilityLabel="Monto de la meta"
                      value={goalAmount}
                      onChangeText={setGoalAmount}
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                      placeholderTextColor={theme.textMuted}
                      style={[input, { fontSize: 20 }]}
                    />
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
                    <TextInput
                      accessibilityLabel="Límite del mes"
                      value={budget ?? (suggestion ? String(suggestion.amount) : '')}
                      onChangeText={setBudget}
                      keyboardType="decimal-pad"
                      placeholder="0.00"
                      placeholderTextColor={theme.textMuted}
                      style={[input, { fontSize: 22 }]}
                    />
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
  input: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  monthBtn: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 16, borderWidth: 2 },
  note: { borderRadius: 16, padding: 12 },
});
