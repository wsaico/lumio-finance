import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { CircularProgressRing } from '@/components/ui/CircularProgressRing';
import { useFormat } from '@/hooks/useFormat';
import { cardRing, resolveCardColors } from '@/lib/card-brands';
import { useAppTheme } from '@/theme/ThemeProvider';

export const CARD_HEIGHT = 176;

const TYPE_LABELS: Record<string, string> = {
  CREDIT_CARD: 'Tarjeta de crédito',
  BANK: 'Cuenta bancaria',
  CASH: 'Efectivo',
  DIGITAL: 'Billetera',
  INVESTMENT: 'Inversión',
};

export function cardAmount(account: any) {
  if (account.accountType !== 'CREDIT_CARD') return Number(account.currentBalance || 0);
  return Math.max(0, Number(account.creditLimit || 0) - Math.abs(Number(account.usedBalance || 0)));
}

/** La cara de una tarjeta: la misma en Inicio y en Cuentas. */
export function AccountCardFace({
  account,
  allAccounts,
  corner,
  footer,
}: {
  account: any;
  allAccounts: any[];
  /** Esquina superior derecha */
  corner?: React.ReactNode;
  /** Esquina inferior derecha */
  footer?: React.ReactNode;
}) {
  const theme = useAppTheme();
  const { formatMaskedMoney } = useFormat();
  const colors = resolveCardColors(account);
  const isCredit = account.accountType === 'CREDIT_CARD';
  const ring = cardRing(account, allAccounts);
  const detail = account.lastFourDigits ? `•••• ${account.lastFourDigits}` : account.currencyCode;

  return (
    <LinearGradient colors={[colors.base, colors.deep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 280 175" preserveAspectRatio="none">
          <Path d="M 196 0 C 168 65, 230 112, 180 175 L 280 175 L 280 0 Z" fill={colors.wave} opacity={0.7} />
        </Svg>
      </View>

      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.name, { fontFamily: theme.font('800') }]}>
            {account.name}
          </Text>
          <Text numberOfLines={1} style={[styles.meta, { fontFamily: theme.font('600') }]}>
            {TYPE_LABELS[account.accountType] || 'Cuenta'} · {detail}
          </Text>
        </View>
        {corner}
      </View>

      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.meta, { fontFamily: theme.font('500') }]}>{isCredit ? 'Disponible' : 'Saldo'}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.amount, { fontFamily: theme.font('800') }]}>
            {formatMaskedMoney(cardAmount(account), account.currencyCode)}
          </Text>
          {isCredit ? (
            <Text style={[styles.meta, { fontFamily: theme.font('600') }]}>
              Deuda: {formatMaskedMoney(Math.abs(Number(account.usedBalance || 0)), account.currencyCode)}
            </Text>
          ) : null}
        </View>
        {ring ? (
          <View style={{ alignItems: 'center', gap: 2 }}>
            <CircularProgressRing
              progress={ring.percent}
              size={56}
              strokeWidth={6}
              color="#FFFFFF"
              trackColor="rgba(255,255,255,0.3)"
              label={`${ring.percent}%`}
              labelColor="#FFFFFF"
            />
            <Text style={[styles.meta, { fontFamily: theme.font('700'), fontSize: 10 }]}>{ring.label}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.row}>
        <Text style={[styles.meta, { fontFamily: theme.font('600') }]}>
          {isCredit && account.closingDay ? `Cierre día ${account.closingDay}` : account.bankName || ''}
        </Text>
        {footer}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 24,
    overflow: 'hidden',
    padding: 16,
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  name: { color: '#FFFFFF', fontSize: 15 },
  meta: { color: 'rgba(255,255,255,0.88)', fontSize: 11.5 },
  amount: { color: '#FFFFFF', fontSize: 22, fontVariant: ['tabular-nums'] },
});
