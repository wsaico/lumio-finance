import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { PremiumCard } from '@/components/ui/PremiumCard';
import { useFormat } from '@/hooks/useFormat';
import { groupAccounts, type GroupableAccount } from '@/lib/account-groups';
import { alphaHex } from '@/lib/color-math';

// "BCP" se lee completo; "Banco Falabella" queda en "BF"
const initials = (name: string) => {
  const words = name.split(" ").filter(Boolean);
  if (words.length > 1) return words.map((w) => w[0]).join("").slice(0, 3).toUpperCase();
  return name.slice(0, name.length <= 4 ? 4 : 2).toUpperCase();
};

/** Tu dinero por banco: Yape aparece dentro del BCP. */
export function AccountGroups<T extends GroupableAccount>({
  accounts,
  onOpen,
}: {
  accounts: T[];
  onOpen: (account: T) => void;
}) {
  const theme = useAppTheme();
  const { formatMaskedMoney } = useFormat();
  const groups = groupAccounts(accounts);
  // Solo aporta cuando algún banco reúne varias cuentas
  if (!groups.some((g) => g.accounts.length > 1)) return null;

  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(16) }}>Por banco</Text>
      {groups.map((group) => {
        const color = group.color || theme.brand;
        return (
          <PremiumCard key={group.key} padding={14} style={{ gap: 10 }}>
            <View style={styles.row}>
              <View style={[styles.badge, { backgroundColor: color }]}>
                <Text style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: 12 }}>
                  {initials(group.name)}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(14.5) }}>{group.name}</Text>
                <Text style={{ color: theme.textMuted, fontFamily: theme.font('600'), fontSize: theme.sp(11) }}>
                  {group.accounts.length} {group.accounts.length === 1 ? 'cuenta' : 'cuentas'}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                {group.available.map((line) => (
                  <Text
                    key={line.code}
                    style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(14), fontVariant: ['tabular-nums'] }}
                  >
                    {formatMaskedMoney(line.amount, line.code)}
                  </Text>
                ))}
                {group.owed.map((line) => (
                  <Text
                    key={`owed-${line.code}`}
                    style={{ color: theme.coral, fontFamily: theme.font('700'), fontSize: theme.sp(11.5), fontVariant: ['tabular-nums'] }}
                  >
                    Debes {formatMaskedMoney(line.amount, line.code)}
                  </Text>
                ))}
              </View>
            </View>
            <View style={styles.members}>
              {group.accounts.map((account) => (
                <Pressable
                  key={account.id}
                  accessibilityRole="button"
                  onPress={() => onOpen(account)}
                  style={[styles.member, { backgroundColor: alphaHex(color, 0.1) }]}
                >
                  <Text style={{ color: theme.text, fontFamily: theme.font('700'), fontSize: theme.sp(12) }}>{account.name}</Text>
                </Pressable>
              ))}
            </View>
          </PremiumCard>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { width: 42, height: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  members: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  member: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999 },
});
