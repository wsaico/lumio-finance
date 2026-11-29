import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  HandCoins,
  Plus,
  TrendingDown,
} from 'lucide-react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { TopAppHeader } from '@/components/navigation/TopAppHeader';
import { CurvedHeroHeader } from '@/components/ui/CurvedHeroHeader';
import { PremiumCard } from '@/components/ui/PremiumCard';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { LoanCard, LoanAvatar } from '@/components/loans/LoanCard';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { EmptyStateCard } from '@/components/ui/EmptyStateCard';
import { ShimmerSkeleton } from '@/components/ui/ShimmerSkeleton';
import { PremiumPreviewGate } from '@/components/ui/PremiumPreviewGate';
import { CreateLoanModal } from '@/components/loans/CreateLoanModal';
import { LoanPaymentModal } from '@/components/loans/LoanPaymentModal';
import { LoanDetailModal } from '@/components/loans/LoanDetailModal';
import { DebtPayoffPlannerSheet } from '@/components/loans/DebtPayoffPlannerSheet';
import { useAccountsPayable, useAccountsReceivable } from '@/hooks/useLoans';
import { useAccounts } from '@/hooks/useAccounts';
import { useExchangeRates } from '@/hooks/useExchangeRates';
import { useFormat } from '@/hooks/useFormat';
import { useManualRefresh } from '@/hooks/useManualRefresh';
import { alphaHex } from '@/lib/color-math';
import { dueLabel, isOpen, isSettled, totalsByCurrency, upcomingInstallments } from '@/lib/loan-insights';
import { rateWarning } from '@/lib/rate-status';
import { triggerHaptic } from '@/lib/haptics';
import type { AccountPayable, AccountReceivable } from '@/types/loans';

const STATUS_FILTERS = [
  { id: 'ALL', label: 'Todos' },
  { id: 'PENDING', label: 'Pendientes' },
  { id: 'PARTIAL', label: 'Parciales' },
  { id: 'OVERDUE', label: 'Vencidos' },
  { id: 'SETTLED', label: 'Liquidados' },
] as const;

export default function LoansScreen() {
  const theme = useAppTheme();
  const { formatMaskedMoney, baseCurrency, isBalanceVisible } = useFormat();
  const { convert, rates } = useExchangeRates();

  const [tab, setTab] = useState<'RECEIVABLE' | 'PAYABLE'>('RECEIVABLE');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [payment, setPayment] = useState<{ loan: AccountReceivable | AccountPayable; mode: 'RECEIVABLE' | 'PAYABLE' } | null>(null);
  const [detailTarget, setDetailTarget] = useState<AccountReceivable | AccountPayable | null>(null);

  const recQuery = useAccountsReceivable();
  const payQuery = useAccountsPayable();
  const { accounts } = useAccounts();

  const recList = recQuery.data || [];
  const payList = payQuery.data || [];

  const activeDebtsCount = useMemo(() => {
    const activeLoans = payList.filter(
      (p) =>
        !(p.metadata as any)?.isCreditCardMirror &&
        p.status !== 'PAID' &&
        p.status !== 'CANCELLED' &&
        Number(p.outstandingBalance || 0) > 0
    ).length;
    const activeCards = accounts.filter(
      (a) => a.accountType === 'CREDIT_CARD' && Number(a.usedBalance || 0) > 0
    ).length;
    return activeLoans + activeCards;
  }, [payList, accounts]);

  const totals = useMemo(() => {
    const converted = (list: (AccountReceivable | AccountPayable)[]) =>
      list
        .filter(isOpen)
        .reduce((sum, loan) => sum + convert(loan.outstandingBalance, loan.currencyCode, baseCurrency), 0);

    const receivable = converted(recList);
    const payable = converted(payList);
    return { receivable, payable, net: receivable - payable };
  }, [recList, payList, baseCurrency, convert]);

  const rateNotice = rateWarning({
    base: baseCurrency,
    used: [...recList, ...payList].filter(isOpen).map((loan) => loan.currencyCode),
    records: rates || [],
  });

  // Cobros y pagos mezclados, lo más urgente primero
  const upcoming = upcomingInstallments([
    ...recList.map((loan) => ({ ...loan, mode: 'RECEIVABLE' as const })),
    ...payList.map((loan) => ({ ...loan, mode: 'PAYABLE' as const })),
  ]);

  const sides = [
    { label: 'Te deben', Icon: ArrowDownLeft, total: totals.receivable, byCurrency: totalsByCurrency(recList) },
    { label: 'Debes', Icon: ArrowUpRight, total: totals.payable, byCurrency: totalsByCurrency(payList) },
  ];

  const activeList = useMemo(() => {
    const raw = tab === 'RECEIVABLE' ? recList : payList;
    if (statusFilter === 'ALL') return raw;
    if (statusFilter === 'SETTLED') return raw.filter(isSettled);
    return raw.filter((l) => l.status === statusFilter);
  }, [tab, recList, payList, statusFilter]);

  const isLoading = recQuery.isLoading || payQuery.isLoading;
  const { refreshing: manualRefreshing, onRefresh: handleManualRefresh } = useManualRefresh(() =>
    Promise.all([recQuery.refetch(), payQuery.refetch()])
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.bg }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={manualRefreshing}
            onRefresh={handleManualRefresh}
            tintColor={theme.brand}
          />
        }
      >
        <CurvedHeroHeader>
          <TopAppHeader
            title="Préstamos"
            subtitle="Cobros y deudas"
            showBack
            onHero
            rightSlot={
              <Pressable
                onPress={() => {
                  triggerHaptic('medium');
                  setCreateOpen(true);
                }}
                style={[styles.addBtn, { backgroundColor: theme.coral }]}
              >
                <Plus size={18} color="#FFFFFF" strokeWidth={2.5} />
              </Pressable>
            }
          />

          <View style={styles.heroCenter}>
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontFamily: theme.font('600'), fontSize: theme.sp(12) }}>
              {totals.net >= 0 ? 'A tu favor en préstamos' : 'Debes más de lo que te deben'}
            </Text>
            <AnimatedNumber
              value={Math.abs(totals.net)}
              currencyCode={baseCurrency}
              hidden={!isBalanceVisible}
              style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: theme.sp(30) }}
            />

            <View style={styles.heroDuo}>
              {sides.map(({ label, Icon, total, byCurrency }) => (
                <View key={label} style={styles.heroMiniBox}>
                  <View style={styles.heroMiniHead}>
                    <Icon size={13} color="#FFFFFF" />
                    <Text style={styles.heroMiniLbl}>{label}</Text>
                  </View>
                  <Text style={[styles.heroMiniVal, { fontFamily: theme.font('800') }]}>
                    {formatMaskedMoney(total)}
                  </Text>
                  {byCurrency.some((item) => item.code !== baseCurrency) ? (
                    <Text style={styles.heroMiniDetail}>
                      {byCurrency.map((item) => formatMaskedMoney(item.amount, item.code)).join(' · ')}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          </View>
        </CurvedHeroHeader>

        <PremiumPreviewGate moduleName="Préstamos y Deudas">
          <View style={styles.body}>
            {rateNotice ? (
              <View style={[styles.notice, { backgroundColor: theme.warningSoft }]}>
                <AlertTriangle size={15} color={theme.warning} />
                <Text style={{ flex: 1, color: theme.text, fontFamily: theme.font('600'), fontSize: theme.sp(11.5) }}>
                  {rateNotice}
                </Text>
              </View>
            ) : null}

            {upcoming.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(14) }}>Lo que viene</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                  {upcoming.map(({ loan, next }) => (
                    <Pressable
                      key={loan.id}
                      onPress={() => {
                        triggerHaptic('selection');
                        setPayment({ loan, mode: loan.mode });
                      }}
                      style={[styles.upcoming, { backgroundColor: theme.card, borderColor: theme.border }]}
                    >
                      <LoanAvatar name={loan.contactName} color={loan.mode === 'RECEIVABLE' ? theme.brand : theme.coral} size={34} />
                      <Text numberOfLines={1} style={{ color: theme.text, fontFamily: theme.font('700'), fontSize: theme.sp(12) }}>
                        {loan.mode === 'RECEIVABLE' ? 'Cobrar a' : 'Pagar a'} {loan.contactName}
                      </Text>
                      <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(15), fontVariant: ['tabular-nums'] }}>
                        {formatMaskedMoney(next.amount, loan.currencyCode)}
                      </Text>
                      <Text style={{ color: (next.days ?? 0) < 0 ? theme.expense : theme.textMuted, fontFamily: theme.font('600'), fontSize: theme.sp(11) }}>
                        {dueLabel(next.days)}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {(tab === 'PAYABLE' || activeDebtsCount > 0) && (
              <Pressable
                onPress={() => {
                  triggerHaptic('selection');
                  setPlannerOpen(true);
                }}
              >
                <PremiumCard padding={14} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View
                    style={[
                      styles.avatar,
                      {
                        backgroundColor: alphaHex(theme.brand, 0.14),
                        borderRadius: theme.iconRadius,
                      },
                    ]}
                  >
                    <TrendingDown size={19} color={theme.brand} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(13.5) }}>
                      Plan para salir de deudas
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontFamily: theme.font('500'), fontSize: 11.5 }}>
                      Compara Avalancha vs Bola de Nieve{activeDebtsCount > 0 ? ` (${activeDebtsCount} activas)` : ''}
                    </Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: theme.brandSoft, paddingHorizontal: 10, paddingVertical: 5 }]}>
                    <Text style={{ color: theme.brand, fontFamily: theme.font('800'), fontSize: 11 }}>
                      Simular
                    </Text>
                  </View>
                </PremiumCard>
              </Pressable>
            )}

            <SegmentedControl
              value={tab}
              onChange={(v) => {
                triggerHaptic('selection');
                setTab(v);
              }}
              options={[
                { id: 'RECEIVABLE', label: `Por Cobrar (${recList.length})` },
                { id: 'PAYABLE', label: `Por Pagar (${payList.length})` },
              ]}
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {STATUS_FILTERS.map((s) => {
                const active = statusFilter === s.id;
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => setStatusFilter(s.id)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? theme.brand : theme.card,
                        borderColor: active ? theme.brand : theme.border,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : theme.textSecondary, fontFamily: theme.font('700'), fontSize: theme.sp(11.5) }}>
                      {s.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {isLoading ? (
              <View style={{ gap: 12 }}>
                <ShimmerSkeleton height={124} borderRadius={22} />
                <ShimmerSkeleton height={124} borderRadius={22} />
              </View>
            ) : activeList.length === 0 ? (
              <EmptyStateCard
                icon={<HandCoins size={28} color={theme.brand} />}
                title={tab === 'RECEIVABLE' ? 'Sin préstamos por cobrar' : 'Sin deudas por pagar'}
                description="Registra tus préstamos otorgados o recibidos y lleva el control de cada amortización."
                actionLabel={tab === 'RECEIVABLE' ? 'Registrar préstamo' : 'Registrar deuda'}
                onAction={() => setCreateOpen(true)}
              />
            ) : (
              <View style={{ gap: 12 }}>
                {activeList.map((loan) => (
                  <LoanCard
                    key={loan.id}
                    loan={loan}
                    mode={tab}
                    baseEquivalent={
                      loan.currencyCode !== baseCurrency
                        ? formatMaskedMoney(convert(loan.outstandingBalance, loan.currencyCode, baseCurrency))
                        : null
                    }
                    onPress={() => setDetailTarget(loan)}
                    onPay={() => setPayment({ loan, mode: tab })}
                  />
                ))}
              </View>
            )}
          </View>
        </PremiumPreviewGate>
      </ScrollView>

      <CreateLoanModal open={createOpen} onOpenChange={setCreateOpen} defaultType={tab} />
      <LoanPaymentModal
        open={Boolean(payment)}
        onOpenChange={(v) => !v && setPayment(null)}
        loan={payment?.loan || null}
        mode={payment?.mode || tab}
      />
      <LoanDetailModal
        open={Boolean(detailTarget)}
        onOpenChange={(v) => !v && setDetailTarget(null)}
        loan={detailTarget}
        mode={tab}
        onRegisterPayment={() => {
          if (detailTarget) setPayment({ loan: detailTarget, mode: tab });
        }}
      />
      <DebtPayoffPlannerSheet open={plannerOpen} onOpenChange={setPlannerOpen} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingBottom: 42 },
  addBtn: { width: 38, height: 38, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  heroCenter: { marginTop: 14, gap: 6 },
  heroDuo: { flexDirection: 'row', gap: 10, marginTop: 8 },
  heroMiniBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    padding: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    gap: 2,
  },
  heroMiniHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroMiniLbl: { color: 'rgba(255,255,255,0.78)', fontSize: 11, fontWeight: '600' },
  heroMiniVal: { color: '#FFFFFF', fontSize: 16, fontVariant: ['tabular-nums'] },
  heroMiniDetail: { color: 'rgba(255,255,255,0.8)', fontSize: 10.5, fontWeight: '600' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 16 },
  upcoming: { width: 156, borderWidth: 1, borderRadius: 20, padding: 12, gap: 5 },
  body: { padding: 16, gap: 14 },
  chipRow: { gap: 8 },
  filterChip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  avatar: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  statusPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
});
