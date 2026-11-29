import React, { useState } from 'react';
import { LayoutAnimation, Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRightLeft, ChevronRight } from 'lucide-react-native';
import { AccountCardFace, CARD_HEIGHT, cardAmount } from '@/components/accounts/AccountCardFace';
import { useFormat } from '@/hooks/useFormat';
import { triggerHaptic } from '@/lib/haptics';
import { useAppTheme } from '@/theme/ThemeProvider';

/** Franja visible de una tarjeta tapada por la siguiente. */
const PEEK = 64;

/**
 * Tarjetas apiladas: la elegida va al frente, completa, y las demás asoman
 * detrás. Se toca una para traerla al frente y otra vez para ver su detalle.
 */
export function AccountStack({
  accounts,
  onOpen,
  onPay,
  allAccounts,
}: {
  accounts: any[];
  /** Todas las cuentas, para calcular qué parte del total tiene cada una */
  allAccounts?: any[];
  onOpen: (account: any) => void;
  onPay?: (account: any) => void;
}) {
  const theme = useAppTheme();
  const { formatMaskedMoney } = useFormat();
  const [selected, setSelected] = useState<string | null>(null);
  const openId = accounts.some((a) => a.id === selected) ? selected : accounts[0]?.id;
  const ordered = [...accounts.filter((a) => a.id !== openId), ...accounts.filter((a) => a.id === openId)];

  return (
    <View>
      {ordered.map((account, index) => {
        const open = account.id === openId;
        const isCredit = account.accountType === 'CREDIT_CARD';
        const money = formatMaskedMoney(cardAmount(account), account.currencyCode);

        return (
          <View key={account.id} style={[styles.outer, { marginTop: index === 0 ? 0 : -(CARD_HEIGHT - PEEK) }]}>
            <AccountCardFace
              account={account}
              allAccounts={allAccounts ?? accounts}
              corner={
                open ? (
                  <ChevronRight size={20} color="#FFFFFF" />
                ) : (
                  <Text style={[styles.peekAmount, { fontFamily: theme.font('800') }]}>{money}</Text>
                )
              }
              footer={
                isCredit && onPay && open ? (
                  <Pressable accessibilityRole="button" onPress={() => onPay(account)} style={styles.payBtn}>
                    <ArrowRightLeft size={12} color="#FFFFFF" />
                    <Text style={[styles.payText, { fontFamily: theme.font('800') }]}>Pagar</Text>
                  </Pressable>
                ) : null
              }
            />
            {/* Capa táctil: deja libre la esquina de "Pagar" */}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityLabel={`${account.name}, ${isCredit ? 'disponible' : 'saldo'} ${money}`}
              accessibilityHint={open ? 'Ver detalle' : 'Mostrar la tarjeta'}
              onPress={() => {
                triggerHaptic('selection');
                if (open) return onOpen(account);
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setSelected(account.id);
              }}
              style={[styles.touch, { bottom: isCredit && onPay && open ? 52 : 0 }]}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    height: CARD_HEIGHT,
    borderRadius: 24,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 6,
  },
  touch: { position: 'absolute', top: 0, left: 0, right: 0 },
  peekAmount: { color: '#FFFFFF', fontSize: 15, fontVariant: ['tabular-nums'] },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  payText: { color: '#FFFFFF', fontSize: 11.5 },
});
