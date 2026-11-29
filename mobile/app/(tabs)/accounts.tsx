import { useExchangeRates } from '@/hooks/useExchangeRates';
import { rateWarning } from '@/lib/rate-status';
import { Chip } from '@/components/ui/kit';
import { ScopeSwitch } from '@/components/business/ScopeSwitch';
import { useScope } from '@/hooks/useScope';
import { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Plus,
  Search,
  Wallet,
  X,
} from 'lucide-react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useAccounts } from '@/hooks/useAccounts';
import { useFormat } from '@/hooks/useFormat';
import { useManualRefresh } from '@/hooks/useManualRefresh';
import { CurvedHeroHeader } from '@/components/ui/CurvedHeroHeader';
import { TopAppHeader } from '@/components/navigation/TopAppHeader';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { EmptyStateCard } from '@/components/ui/EmptyStateCard';
import { AccountStack } from '@/components/accounts/AccountStack';
import { AccountGroups } from '@/components/accounts/AccountGroups';
import { AccountFormModal } from '@/components/accounts/AccountFormModal';
import { alphaHex } from '@/lib/color-math';
import { triggerHaptic } from '@/lib/haptics';

const REGULAR_FILTERS = [
  { id: 'ALL', label: 'Todas' },
  { id: 'BANK', label: 'Bancos' },
  { id: 'DIGITAL', label: 'Billeteras' },
  { id: 'CASH', label: 'Efectivo' },
  { id: 'INVESTMENT', label: 'Inversión' },
] as const;

export default function AccountsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { formatMaskedMoney, baseCurrency, isBalanceVisible } = useFormat();
  const { scope } = useScope();
  const { rates } = useExchangeRates();
  const {
    accounts,
    liquidBalanceConverted,
    totalCreditDebtConverted,
    netWorthConverted,
    refetch,
    isLoading,
  } = useAccounts(scope);
  // Mientras cargan no se muestra "S/ 0.00" ni "Aún no tienes cuentas" como si fuera cierto
  const loading = isLoading && accounts.length === 0;
  const money = (value: number) => (loading ? '…' : formatMaskedMoney(value));

  const { refreshing, onRefresh } = useManualRefresh(refetch);

  const [modalOpen, setModalOpen] = useState(false);
  const [defaultModalType, setDefaultModalType] = useState<
    'CASH' | 'BANK' | 'DIGITAL' | 'CREDIT_CARD' | 'INVESTMENT'
  >('BANK');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  const exchangeWarning = rateWarning({ base: baseCurrency, used: accounts.map((a) => a.currencyCode), records: rates });
  const creditCards = accounts.filter((a) => a.accountType === 'CREDIT_CARD');
  const regularAccounts = accounts.filter((a) => a.accountType !== 'CREDIT_CARD');

  const filteredRegular = useMemo(() => {
    const q = search.trim().toLowerCase();
    return regularAccounts.filter((acc) => {
      if (typeFilter !== 'ALL' && acc.accountType !== typeFilter) return false;
      if (!q) return true;
      return (
        String(acc.name || '').toLowerCase().includes(q) ||
        String(acc.bankName || '').toLowerCase().includes(q) ||
        String(acc.currencyCode || '').toLowerCase().includes(q)
      );
    });
  }, [regularAccounts, search, typeFilter]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return creditCards;
    return creditCards.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.bankName || '').toLowerCase().includes(q) ||
        String(c.currencyCode || '').toLowerCase().includes(q)
    );
  }, [creditCards, search]);

  const openCreateModal = (
    type: 'CASH' | 'BANK' | 'DIGITAL' | 'CREDIT_CARD' | 'INVESTMENT' = 'BANK'
  ) => {
    triggerHaptic('medium');
    setDefaultModalType(type);
    setModalOpen(true);
  };

  return (
    <View style={[styles.flex, { backgroundColor: theme.bg }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 16 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.brand} />
        }
      >
        <CurvedHeroHeader bottomRadius={34}>
          <TopAppHeader
            onHero
            title="Mis Cuentas"
            subtitle="Consolidado multimoneda"
            rightSlot={
              <Pressable
                onPress={() => openCreateModal('BANK')}
                style={[styles.addHeroBtn, { backgroundColor: theme.coral }]}
                accessibilityLabel="Nueva cuenta o tarjeta"
              >
                <Plus size={18} color="#FFFFFF" strokeWidth={2.6} />
              </Pressable>
            }
          />

          <View style={styles.heroCenter}>
            {loading ? (
              <Text style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: theme.sp(32) }}>…</Text>
            ) : (
              <AnimatedNumber
                value={netWorthConverted}
                currencyCode={baseCurrency}
                hidden={!isBalanceVisible}
                style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: theme.sp(32) }}
              />
            )}
            <Text style={{ color: 'rgba(255,255,255,0.78)', fontFamily: theme.font('600'), fontSize: 12 }}>
              Patrimonio Neto Convertido
            </Text>

            <View style={styles.metricsRow}>
              <View style={styles.metricPill}>
                <Text style={styles.metricLabel}>Liquidez</Text>
                <Text style={styles.metricVal}>{money(liquidBalanceConverted)}</Text>
              </View>
              <View style={styles.metricPill}>
                <Text style={styles.metricLabel}>Deuda Tarjetas</Text>
                <Text style={[styles.metricVal, { color: '#FFC2A8' }]}>
                  {money(totalCreditDebtConverted)}
                </Text>
              </View>
            </View>
          </View>
        </CurvedHeroHeader>

        <View style={styles.content}>
          <ScopeSwitch />
          {exchangeWarning ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/exchange-rates' as any)}
              style={{ borderRadius: 18, padding: 12, backgroundColor: theme.tints.peach }}
            >
              <Text style={{ color: theme.onTint, fontFamily: theme.font('700'), fontSize: 12.5 }}>{exchangeWarning}</Text>
            </Pressable>
          ) : null}
          {/* Search & Quick Add Bar when user has several accounts */}
          {accounts.length > 3 ? (
            <View style={{ gap: 10 }}>
              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: theme.card, borderColor: theme.border },
                ]}
              >
                <Search size={16} color={theme.textMuted} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Buscar cuenta, banco o moneda..."
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.searchInput,
                    { color: theme.text, fontFamily: theme.font('600'), fontSize: theme.sp(13) },
                  ]}
                />
                {search ? (
                  <Pressable onPress={() => setSearch('')} hitSlop={8}>
                    <X size={15} color={theme.textMuted} />
                  </Pressable>
                ) : null}
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 7 }}
              >
                {REGULAR_FILTERS.map((f) => (
                  <Chip key={f.id} label={f.label} selected={typeFilter === f.id} onPress={() => setTypeFilter(f.id)} />
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* My Cards Carousel */}
          <View style={{ gap: 10 }}>
            <View style={styles.sectionHeader}>
              <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(16) }}>
                Mis Tarjetas ({filteredCards.length})
              </Text>
              <Pressable
                onPress={() => openCreateModal('CREDIT_CARD')}
                style={[
                  styles.sectionAddBtn,
                  { backgroundColor: theme.brandSoft, borderColor: alphaHex(theme.brand, 0.25) },
                ]}
              >
                <Plus size={14} color={theme.brand} strokeWidth={2.5} />
                <Text style={{ color: theme.brand, fontFamily: theme.font('800'), fontSize: 12 }}>
                  Agregar tarjeta
                </Text>
              </Pressable>
            </View>

            {filteredCards.length > 0 ? (
              <AccountStack
                accounts={filteredCards}
                onOpen={(card) => router.push(`/accounts/${card.id}` as any)}
                onPay={(card) => router.push(`/transactions/new?type=TRANSFER&toAccountId=${card.id}` as any)}
              />
            ) : creditCards.length === 0 && !loading ? (
              <Pressable
                onPress={() => openCreateModal('CREDIT_CARD')}
                style={[
                  styles.plusTile,
                  { flexDirection: 'row', gap: 10, backgroundColor: theme.brandSoft, borderColor: theme.border, borderStyle: 'dashed' },
                ]}
              >
                <Plus size={22} color={theme.brand} />
                <Text style={{ color: theme.brand, fontFamily: theme.font('800'), fontSize: 13.5 }}>
                  Agregar tarjeta de crédito
                </Text>
              </Pressable>
            ) : null}
          </View>

          {/* Regular Accounts List */}
          <View style={{ gap: 10 }}>
            <View style={styles.sectionHeader}>
              <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(16), flex: 1 }}>
                Cuentas y Billeteras ({filteredRegular.length})
              </Text>
              <Pressable
                onPress={() => openCreateModal('BANK')}
                style={[styles.sectionAddBtn, { backgroundColor: theme.coral }]}
              >
                <Plus size={14} color="#FFFFFF" strokeWidth={2.5} />
                <Text style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: 12 }}>
                  Nueva cuenta
                </Text>
              </Pressable>
            </View>

            {loading ? null : regularAccounts.length === 0 && creditCards.length === 0 ? (
              <EmptyStateCard
                icon={<Wallet size={28} color={theme.brand} />}
                title="Aún no tienes cuentas"
                description="Crea tu primera cuenta de banco, efectivo o billetera para comenzar."
                actionLabel="Crear cuenta"
                onAction={() => openCreateModal('BANK')}
              />
            ) : filteredRegular.length === 0 ? (
              <EmptyStateCard
                icon={<Search size={26} color={theme.brand} />}
                title="Sin resultados en este filtro"
                description="Prueba con otro término o limpia el filtro actual."
              />
            ) : (
              <AccountStack accounts={filteredRegular} allAccounts={accounts} onOpen={(acc) => router.push(`/accounts/${acc.id}` as any)} />
            )}
          </View>

          <AccountGroups accounts={accounts} onOpen={(acc) => router.push(`/accounts/${acc.id}` as any)} />
        </View>
      </ScrollView>

      <AccountFormModal
        open={modalOpen}
        defaultType={defaultModalType}
        onClose={() => setModalOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  addHeroBtn: {
    width: 38,
    height: 38,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCenter: { alignItems: 'center', marginTop: 14, gap: 4 },
  metricsRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  metricPill: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: 'center',
  },
  metricLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 10.5, fontWeight: '600' },
  metricVal: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'], marginTop: 2 },
  content: { padding: 16, gap: 18 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  searchInput: { flex: 1, paddingVertical: 2 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  plusTile: {
    height: 110,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
