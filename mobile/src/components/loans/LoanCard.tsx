import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react-native';
import { PremiumCard } from '@/components/ui/PremiumCard';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useFormat } from '@/hooks/useFormat';
import { dueLabel, isSettled, nextInstallment } from '@/lib/loan-insights';
import { alphaHex } from '@/lib/color-math';
import { triggerHaptic } from '@/lib/haptics';
import type { AccountPayable, AccountReceivable } from '@/types/loans';

export function LoanAvatar({ name, color, size = 44 }: { name: string; color: string; size?: number }) {
  const theme = useAppTheme();
  const initials = (name || '?')
    .split(' ')
    .filter(Boolean)
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: 999, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: size * 0.32 }}>{initials}</Text>
    </View>
  );
}

export function LoanCard({
  loan,
  mode,
  baseEquivalent,
  onPress,
  onPay,
}: {
  loan: AccountReceivable | AccountPayable;
  mode: 'RECEIVABLE' | 'PAYABLE';
  /** Equivalente en la moneda principal cuando el préstamo es en otra */
  baseEquivalent: string | null;
  onPress: () => void;
  onPay: () => void;
}) {
  const theme = useAppTheme();
  const { formatMaskedMoney } = useFormat();

  const lent = mode === 'RECEIVABLE';
  const done = isSettled(loan);
  const next = nextInstallment(loan);
  const late = !done && (loan.status === 'OVERDUE' || (next?.days ?? 0) < 0);
  const percent = done ? 100 : Math.round(Math.min(100, Math.max(0, loan.percentPaid || 0)));
  const tone = done ? theme.income : late ? theme.expense : lent ? theme.brand : theme.coral;
  const status = done ? (lent ? 'Cobrado' : 'Pagado') : late ? 'Vencido' : loan.status === 'PARTIAL' ? 'En curso' : 'Pendiente';
  const segments = next && next.count > 1 && next.count <= 12 ? next.count : 0;
  const muted = { color: theme.textMuted, fontFamily: theme.font('600'), fontSize: theme.sp(11) };

  return (
    <Pressable onPress={onPress}>
      <PremiumCard padding={16} style={{ gap: 12 }}>
        <View style={styles.row}>
          <LoanAvatar name={loan.contactName} color={tone} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(15) }}>
              {loan.contactName}
            </Text>
            <Text style={muted}>
              {lent ? 'Te debe' : 'Le debes'} · {loan.currencyCode}
            </Text>
          </View>
          <View style={[styles.status, { backgroundColor: alphaHex(tone, 0.14) }]}>
            <Text style={{ color: tone, fontFamily: theme.font('800'), fontSize: 11 }}>{status}</Text>
          </View>
        </View>

        <View>
          <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(23), fontVariant: ['tabular-nums'] }}>
            {formatMaskedMoney(done ? loan.originalAmount : loan.outstandingBalance, loan.currencyCode)}
          </Text>
          <Text style={muted}>
            {done ? 'Total saldado' : `de ${formatMaskedMoney(loan.originalAmount, loan.currencyCode)}`}
            {!done && baseEquivalent ? ` · ≈ ${baseEquivalent}` : ''}
          </Text>
        </View>

        <View style={{ gap: 5 }}>
          {segments > 0 ? (
            <View style={{ flexDirection: 'row', gap: 3 }}>
              {Array.from({ length: segments }, (_, index) => (
                <View
                  key={index}
                  style={[styles.segment, { backgroundColor: index < (next?.number ?? 1) - 1 ? tone : theme.muted }]}
                />
              ))}
            </View>
          ) : (
            <View style={[styles.track, { backgroundColor: theme.muted }]}>
              <View style={{ width: `${percent}%`, height: '100%', backgroundColor: tone, borderRadius: 999 }} />
            </View>
          )}
          <View style={styles.between}>
            <Text style={muted}>
              {percent}% {lent ? 'cobrado' : 'pagado'}
            </Text>
            {next ? <Text style={[muted, late && { color: theme.expense }]}>{dueLabel(next.days)}</Text> : null}
          </View>
        </View>

        {next ? (
          <View style={styles.between}>
            <View>
              <Text style={muted}>{next.count > 1 ? `Cuota ${next.number} de ${next.count}` : 'Pago único'}</Text>
              <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(14), fontVariant: ['tabular-nums'] }}>
                {formatMaskedMoney(next.amount, loan.currencyCode)}
              </Text>
            </View>
            <Pressable
              onPress={(event) => {
                event.stopPropagation?.();
                triggerHaptic('medium');
                onPay();
              }}
              style={[styles.payButton, { backgroundColor: lent ? theme.brand : theme.coral }]}
            >
              {lent ? <ArrowDownLeft size={14} color="#FFFFFF" /> : <ArrowUpRight size={14} color="#FFFFFF" />}
              <Text style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: theme.sp(12) }}>
                {lent ? 'Registrar cobro' : 'Registrar pago'}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </PremiumCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  status: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  segment: { flex: 1, height: 7, borderRadius: 999 },
  track: { height: 7, borderRadius: 999, overflow: 'hidden' },
  payButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 999 },
});
