import React, { useState } from 'react';
import { Alert, Platform, Pressable, RefreshControl, ScrollView, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  Bell,
  CalendarClock,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  HelpCircle,
  Landmark,
  Mail,
  PiggyBank,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  WifiOff,
  Zap,
} from 'lucide-react-native';
import { ConfirmAlertModal } from '@/components/alerts/ConfirmAlertModal';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Card } from '@/components/ui/kit';
import { PremiumBottomSheet } from '@/components/ui/PremiumBottomSheet';
import { useEmailPending } from '@/hooks/useEmailPending';
import { useManualRefresh } from '@/hooks/useManualRefresh';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { useOverview, type OverviewAccount } from '@/hooks/useOverview';
import { useUser } from '@/hooks/useUser';
import { apiPost } from '@/lib/api-client';
import { getCurrencySymbol } from '@/lib/currencies';
import { triggerHaptic } from '@/lib/haptics';
import { useSettingsStore } from '@/stores/settings-store';
import { showAppToast } from '@/stores/toast-store';
import { useAppTheme } from '@/theme/ThemeProvider';

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic'];
const FULL_MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const cardColor = (account: OverviewAccount) => {
  const name = `${account.name} ${account.bankName || ''}`.toLowerCase();
  if (name.includes('yape')) return '#6D2077';
  if (name.includes('plin')) return '#00857A';
  if (name.includes('bcp') || name.includes('crédito del perú')) return '#002A8D';
  if (name.includes('interbank')) return '#00703C';
  if (name.includes('bbva')) return '#072146';
  if (name.includes('scotia')) return '#B50D14';
  return account.color || '#3C3489';
};

const cardIcon = (account: OverviewAccount) => {
  if (account.isCredit) return CreditCard;
  if (account.isSavings) return PiggyBank;
  if (account.type === 'DIGITAL') return Smartphone;
  if (account.type === 'CASH') return Banknote;
  return Landmark;
};

export default function HomeScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { profile } = useUser();
  const { data, isLoading, isError, refetch } = useOverview();
  const email = useEmailPending();
  const { isOffline, pendingCount, failed, discardFailed, isSyncing, flushQueue } = useOfflineSync(false);
  const isBalanceVisible = useSettingsStore((s) => s.isBalanceVisible);
  const setBalanceVisible = useSettingsStore((s) => s.setIsBalanceVisible);
  const widgets = useSettingsStore((s) => s.homeWidgets);
  const [helpOpen, setHelpOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const { refreshing, onRefresh } = useManualRefresh(() => Promise.all([refetch(), email.refetch()]));

  const handsFree = useMutation({
    mutationFn: (enabled: boolean) => apiPost('/api/memory', { action: 'toggle_hands_free', enabled }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['email-pending'] });
      queryClient.invalidateQueries({ queryKey: ['memory'] });
    },
    onError: () => showAppToast.error({ title: 'No se pudo actualizar el Modo Manos Libres' }),
  });

  const go = (href: string) => {
    triggerHaptic('selection');
    router.push(href as any);
  };

  const currency = data?.currency || 'PEN';
  const money = (value: number, decimals = 0, code = currency) => {
    const symbol = getCurrencySymbol(code);
    if (!isBalanceVisible) return `${symbol} ••••`;
    const [whole, fraction] = Math.abs(value).toFixed(decimals).split('.');
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${value < 0 ? '-' : ''}${symbol} ${grouped}${fraction ? `.${fraction}` : ''}`;
  };

  const monthName = data ? FULL_MONTHS[Number(data.month.slice(5)) - 1] : '';
  const barTotal = Math.max(data?.income || 0, (data?.spent || 0) + (data?.toPay || 0), 1);
  const chartMax = Math.max(1, ...(data?.history || []).flatMap((h) => [h.income, h.expense]));
  const pending = email.data?.pending?.length || 0;
  const nextPayment = data?.upcoming[0];

  const strong = { color: theme.text, fontFamily: theme.font('800'), fontSize: 15 } as const;
  const body = { color: theme.text, fontFamily: theme.font('700'), fontSize: 13.5 } as const;
  const muted = { color: theme.textMuted, fontFamily: theme.font('600'), fontSize: 12 } as const;
  const onBrand = { color: '#FFFFFF', fontFamily: theme.font('600'), fontSize: 12.5 } as const;

  const heroButton = (label: string, onPress: () => void, icon: React.ReactNode) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        triggerHaptic('selection');
        onPress();
      }}
      style={({ pressed }) => ({
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFFFFF',
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {icon}
    </Pressable>
  );

  const badge = (color: string, icon: React.ReactNode) => (
    <View style={{ width: 40, height: 40, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: color }}>
      {icon}
    </View>
  );

  const link = (label: string, href: string) => (
    <Pressable accessibilityRole="link" onPress={() => go(href)} style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={{ color: theme.brand, fontFamily: theme.font('800'), fontSize: 12 }}>{label}</Text>
      <ChevronRight size={15} color={theme.brand} />
    </Pressable>
  );

  const banner = (color: string, icon: React.ReactNode, text: string, onPress: () => void, action?: React.ReactNode) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, borderWidth: 1, borderColor: color }}
    >
      {icon}
      <Text style={[body, { flex: 1, fontSize: 12 }]}>{text}</Text>
      {action}
    </Pressable>
  );

  const askDiscard = () => {
    if (Platform.OS === 'web') {
      setDiscardOpen(true);
      return;
    }
    Alert.alert('Descartar', '¿Descartar los movimientos rechazados? No se podrán recuperar.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => void discardFailed() },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.brand} />}
      >
        {/* CUÁNTO QUEDA */}
        <View
          style={{
            backgroundColor: theme.brand,
            paddingTop: Math.max(insets.top, 12) + 8,
            paddingHorizontal: 18,
            paddingBottom: 20,
            borderBottomLeftRadius: 32,
            borderBottomRightRadius: 32,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text numberOfLines={1} style={[onBrand, { flex: 1, fontFamily: theme.font('800'), fontSize: 15 }]}>
              Hola{data?.firstName ? `, ${data.firstName}` : ''}
            </Text>
            {heroButton(
              isBalanceVisible ? 'Ocultar montos' : 'Mostrar montos',
              () => setBalanceVisible(!isBalanceVisible),
              isBalanceVisible ? <Eye size={18} color={theme.brand} /> : <EyeOff size={18} color={theme.brand} />
            )}
            {heroButton('Ayuda', () => setHelpOpen(true), <HelpCircle size={18} color={theme.brand} />)}
            {heroButton('Notificaciones', () => go('/notifications'), <Bell size={18} color={theme.brand} />)}
            {heroButton('Ajustes', () => go('/settings'), <Settings size={18} color={theme.brand} />)}
          </View>

          {data ? (
            <>
              <Text style={[onBrand, { marginTop: 16 }]}>
                {data.income > 0
                  ? data.free >= 0
                    ? `Te queda de ${monthName}`
                    : `Te pasaste en ${monthName}`
                  : `Gastado en ${monthName}`}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: 40 }}
              >
                {money(data.income > 0 ? data.free : data.spent)}
              </Text>
              <Text style={onBrand}>
                {data.income > 0
                  ? data.free >= 0
                    ? `${money(data.perDay || 0)} al día por ${data.daysLeft} ${data.daysLeft === 1 ? 'día' : 'días'}`
                    : 'Tus gastos y pagos superan lo que entró.'
                  : 'Registra tus ingresos del mes para saber cuánto te queda.'}
              </Text>
              <View
                style={{ flexDirection: 'row', height: 10, borderRadius: 99, overflow: 'hidden', marginTop: 12, gap: 2, backgroundColor: 'rgba(0,0,0,0.3)' }}
              >
                <View style={{ width: `${(data.spent / barTotal) * 100}%`, backgroundColor: '#FFFFFF' }} />
                <View style={{ width: `${(data.toPay / barTotal) * 100}%`, backgroundColor: 'rgba(255,255,255,0.55)' }} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, flexWrap: 'wrap', gap: 6 }}>
                <Text style={[onBrand, { fontSize: 11.5 }]}>Gastado {money(data.spent)}</Text>
                <Text style={[onBrand, { fontSize: 11.5 }]}>Por pagar {money(data.toPay)}</Text>
                <Text style={[onBrand, { fontSize: 11.5 }]}>Entró {money(data.income)}</Text>
              </View>
              {data.otherCurrencies.map((o) => (
                <Text key={o.code} style={[onBrand, { fontSize: 11.5, marginTop: 6 }]}>
                  Además gastaste {money(o.spent, 2, o.code)} ({o.code}).
                </Text>
              ))}
            </>
          ) : (
            <Text style={[onBrand, { marginVertical: 40, textAlign: 'center' }]}>
              {isLoading ? 'Cargando tu resumen...' : isError ? 'No se pudo cargar. Desliza para reintentar.' : ''}
            </Text>
          )}
        </View>

        <View style={{ padding: 12, gap: 12 }}>
          {isOffline || pendingCount > 0
            ? banner(
                isOffline ? theme.warning : theme.brand,
                isOffline ? <WifiOff size={16} color={theme.warning} /> : <RefreshCw size={16} color={theme.brand} />,
                isOffline
                  ? `Sin conexión${pendingCount > 0 ? ` · ${pendingCount} en cola` : '. Puedes registrar igual.'}`
                  : isSyncing
                    ? `Sincronizando ${pendingCount}...`
                    : `${pendingCount} por sincronizar · Toca para enviar`,
                () => void flushQueue(true)
              )
            : null}
          {failed.count > 0
            ? banner(
                theme.warning,
                <RefreshCw size={16} color={theme.warning} />,
                `${failed.count} sin registrar: ${failed.reason} · Toca para reintentar`,
                () => void flushQueue(true),
                <Pressable accessibilityRole="button" onPress={askDiscard}>
                  <Text style={{ color: theme.warning, fontFamily: theme.font('800'), fontSize: 12 }}>Descartar</Text>
                </Pressable>
              )
            : null}
          {profile?.demo_mode_active
            ? banner(
                theme.warning,
                <Sparkles size={16} color={theme.warning} />,
                'Modo demostración con datos de ejemplo. Toca para administrarlo.',
                () => go('/settings/general')
              )
            : null}

          {data ? (
            <>
              {/* CUENTAS: tarjetas deslizables */}
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }}>
                  <Text style={strong}>Tus cuentas</Text>
                  <Text style={muted}>Tienes {money(data.totalInAccounts, 2)}</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={252}
                  decelerationRate="fast"
                  contentContainerStyle={{ gap: 12 }}
                >
                  {data.accounts.map((account) => {
                    const Icon = cardIcon(account);
                    return (
                      <Pressable
                        key={account.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${account.name}, ${account.isCredit ? 'debes' : 'saldo'} ${money(account.amount, 2, account.currency)}`}
                        onPress={() => go(`/accounts/${account.id}`)}
                        style={({ pressed }) => ({
                          width: 240,
                          height: 136,
                          borderRadius: 24,
                          padding: 16,
                          justifyContent: 'space-between',
                          backgroundColor: cardColor(account),
                          transform: [{ scale: pressed ? 0.97 : 1 }],
                        })}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <Text numberOfLines={1} style={{ flex: 1, color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: 15 }}>
                            {account.name}
                          </Text>
                          <Icon size={20} color="#FFFFFF" />
                        </View>
                        <View>
                          <Text style={[onBrand, { fontSize: 11.5 }]}>
                            {account.isCredit
                              ? `Debes${account.paymentDueDay ? ` · paga el día ${account.paymentDueDay}` : ''}`
                              : `Saldo${account.lastFour ? ` · •••• ${account.lastFour}` : ''}`}
                          </Text>
                          <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: 24 }}>
                            {money(account.amount, 2, account.currency)}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => go('/(tabs)/accounts')}
                    style={{
                      width: 130,
                      height: 136,
                      borderRadius: 24,
                      borderWidth: 2,
                      borderStyle: 'dashed',
                      borderColor: theme.border,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    <Plus size={22} color={theme.textMuted} />
                    <Text style={muted}>Añadir</Text>
                  </Pressable>
                </ScrollView>
              </View>

              {/* INGRESOS VS GASTOS */}
              {widgets.charts !== false ? (
                <Card>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={strong}>Ingresos vs gastos</Text>
                    {link('Análisis', '/analysis')}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 24 }}>
                    <View>
                      <Text style={muted}>Entró</Text>
                      <Text style={[strong, { color: theme.income }]}>{money(data.income)}</Text>
                    </View>
                    <View>
                      <Text style={muted}>Salió</Text>
                      <Text style={[strong, { color: theme.expense }]}>{money(data.spent)}</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                    {data.history.map((h) => (
                      <View key={h.month} style={{ alignItems: 'center', gap: 4 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 90 }}>
                          <View style={{ width: 11, borderRadius: 5, height: (h.income / chartMax) * 90, backgroundColor: theme.income }} />
                          <View style={{ width: 11, borderRadius: 5, height: (h.expense / chartMax) * 90, backgroundColor: theme.expense }} />
                        </View>
                        <Text style={[muted, { fontSize: 11 }]}>{MONTHS[Number(h.month.slice(5)) - 1]}</Text>
                      </View>
                    ))}
                  </View>
                  {data.changeVsPrevious !== null ? (
                    <Text style={[body, { fontSize: 12 }]}>
                      {data.changeVsPrevious <= 0
                        ? `Gastas ${Math.abs(data.changeVsPrevious)}% menos que el mes pasado a esta fecha.`
                        : `Gastas ${data.changeVsPrevious}% más que el mes pasado a esta fecha.`}
                    </Text>
                  ) : null}
                </Card>
              ) : null}

              {/* COLCHÓN */}
              {widgets.kpis !== false ? (
                <Card>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    {badge(theme.incomeSoft, <ShieldCheck size={20} color={theme.income} />)}
                    <View style={{ flex: 1 }}>
                      <Text style={strong}>Colchón financiero</Text>
                      <Text style={muted}>
                        {data.cushion.available ? `Tu ahorro cubre ${data.cushion.months} meses` : data.cushion.reason}
                      </Text>
                    </View>
                    {data.cushion.available ? <Text style={strong}>{money(data.cushion.saved)}</Text> : null}
                  </View>
                  {data.cushion.available ? (
                    <>
                      <View style={{ flexDirection: 'row', gap: 4 }}>
                        {Array.from({ length: data.cushion.targetMonths }, (_, i) => (
                          <View
                            key={i}
                            style={{
                              flex: 1,
                              height: 10,
                              borderRadius: 99,
                              backgroundColor:
                                data.cushion.available && i < Math.floor(data.cushion.months) ? theme.income : theme.muted,
                            }}
                          />
                        ))}
                      </View>
                      <Text style={muted}>
                        {data.cushion.missing > 0
                          ? `Meta de ${data.cushion.targetMonths} meses: faltan ${money(data.cushion.missing)}`
                          : 'Meta cumplida.'}
                      </Text>
                    </>
                  ) : null}
                </Card>
              ) : null}

              {/* ATENCIÓN */}
              {widgets.recentTx !== false ? (
                <Card>
                  <Text style={strong}>Necesita tu atención</Text>
                  {pending > 0 ? (
                    <Pressable accessibilityRole="button" onPress={() => go('/pending')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      {badge(theme.brandSoft, <Mail size={19} color={theme.brand} />)}
                      <Text style={[body, { flex: 1 }]}>
                        {pending} {pending === 1 ? 'gasto' : 'gastos'} por aprobar
                      </Text>
                      <ChevronRight size={17} color={theme.textMuted} />
                    </Pressable>
                  ) : null}
                  {nextPayment ? (
                    <Pressable accessibilityRole="button" onPress={() => go('/subscriptions')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      {badge(theme.warningSoft, <CalendarClock size={19} color={theme.warning} />)}
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={body}>{nextPayment.title}</Text>
                        <Text style={muted}>
                          Vence {nextPayment.dueDate.split('-').reverse().join('/')} · {money(nextPayment.amount, 2)}
                        </Text>
                      </View>
                      <ChevronRight size={17} color={theme.textMuted} />
                    </Pressable>
                  ) : null}
                  {!pending && !nextPayment ? <Text style={muted}>Estás al día.</Text> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    {badge(theme.brandSoft, <Zap size={19} color={theme.brand} />)}
                    <View style={{ flex: 1 }}>
                      <Text style={body}>Manos libres</Text>
                      <Text style={muted}>
                        {email.data?.gmailConnected
                          ? 'Registra solo los gastos de tu correo.'
                          : 'Conecta tu correo desde la web para activarlo.'}
                      </Text>
                    </View>
                    <Switch
                      accessibilityLabel="Manos libres"
                      value={Boolean(email.data?.handsFreeMode && email.data?.gmailConnected)}
                      disabled={!email.data?.gmailConnected || handsFree.isPending}
                      onValueChange={(v) => handsFree.mutate(v)}
                      trackColor={{ true: theme.brand }}
                    />
                  </View>
                </Card>
              ) : null}

              {/* EN QUÉ SE FUE */}
              {widgets.budgets !== false ? (
                <Card>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={strong}>En qué se fue</Text>
                    {link('Ver movimientos', '/(tabs)/transactions')}
                  </View>
                  {data.categories.length === 0 ? <Text style={muted}>Aún no hay gastos este mes.</Text> : null}
                  {data.categories.slice(0, 4).map((category) => {
                    const ratio = category.limit ? category.spent / category.limit : null;
                    return (
                      <View key={category.id || 'none'} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        {badge(category.color, <CategoryIcon name={category.icon} size={19} />)}
                        <View style={{ flex: 1, gap: 3 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                            <Text numberOfLines={1} style={[body, { flex: 1 }]}>{category.name}</Text>
                            <Text style={body}>
                              {money(category.spent)}
                              {category.limit ? <Text style={muted}> de {money(category.limit)}</Text> : null}
                            </Text>
                          </View>
                          {ratio !== null ? (
                            <>
                              <View style={{ height: 6, borderRadius: 99, overflow: 'hidden', backgroundColor: theme.muted }}>
                                <View
                                  style={{
                                    height: 6,
                                    width: `${Math.min(100, ratio * 100)}%`,
                                    backgroundColor: ratio > 1 ? theme.expense : ratio >= 0.85 ? theme.warning : theme.brand,
                                  }}
                                />
                              </View>
                              <Text style={[muted, { fontSize: 11 }]}>
                                {ratio > 1 ? 'Te pasaste' : ratio >= 0.85 ? 'Casi al límite' : 'Vas bien'}
                              </Text>
                            </>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </Card>
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>

      <PremiumBottomSheet open={helpOpen} onClose={() => setHelpOpen(false)} title="Tu Inicio">
        <View style={{ gap: 10, padding: 4 }}>
          {[
            'Te queda = lo que entró este mes, menos lo gastado y los pagos programados.',
            'Transferencias, préstamos y ajustes de saldo no cuentan como gasto ni ingreso.',
            'El colchón usa las cuentas de ahorro frente a tu gasto básico mensual.',
            'Pronto habrá un video aquí.',
          ].map((line) => (
            <Text key={line} style={body}>{line}</Text>
          ))}
        </View>
      </PremiumBottomSheet>

      <ConfirmAlertModal
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        variant="danger"
        title="¿Descartar los rechazados?"
        description="No se podrán recuperar."
        confirmLabel="Descartar"
        onConfirm={async () => {
          await discardFailed();
          setDiscardOpen(false);
        }}
      />
    </View>
  );
}
