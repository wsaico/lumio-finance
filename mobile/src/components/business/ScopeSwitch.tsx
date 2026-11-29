import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Building2, User } from 'lucide-react-native';
import { PremiumBottomSheet } from '@/components/ui/PremiumBottomSheet';
import { GradientFill, PillButton } from '@/components/ui/kit';
import { useScope } from '@/hooks/useScope';
import { triggerHaptic } from '@/lib/haptics';
import { useAppTheme } from '@/theme/ThemeProvider';

/** Personal o Empresa. Sin empresa creada, invita a crearla. */
export function ScopeSwitch() {
  const theme = useAppTheme();
  const router = useRouter();
  const { scope, setScope, business } = useScope();
  const [ask, setAsk] = useState(false);

  const option = (value: 'PERSONAL' | 'BUSINESS', label: string, Icon: typeof User) => {
    const active = scope === value;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={() => {
          triggerHaptic('selection');
          if (value === 'BUSINESS' && !business) setAsk(true);
          else setScope(value);
        }}
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          borderRadius: 999,
          paddingVertical: 8,
          overflow: 'hidden',
        }}
      >
        {active ? <GradientFill colors={theme.brandGradient} /> : null}
        <View style={{ zIndex: 1 }}>
          <Icon size={15} color={active ? '#FFFFFF' : theme.textMuted} />
        </View>
        <Text numberOfLines={1} style={{ color: active ? '#FFFFFF' : theme.textMuted, fontFamily: theme.font('800'), fontSize: 12.5 }}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <>
      <View style={{ flexDirection: 'row', backgroundColor: theme.card, borderRadius: 999, padding: 4, borderWidth: 1, borderColor: theme.border }}>
        {option('PERSONAL', 'Personal', User)}
        {option('BUSINESS', business?.name || 'Empresa', Building2)}
      </View>
      <PremiumBottomSheet open={ask} onClose={() => setAsk(false)} title="Crea tu empresa primero">
        <View style={{ gap: 14, padding: 4 }}>
          <Text style={{ color: theme.textMuted, fontFamily: theme.font('500'), fontSize: theme.sp(14) }}>
            Así verás las finanzas de tu negocio aparte y podrás registrar sus gastos.
          </Text>
          <PillButton
            label="Crear empresa"
            onPress={() => {
              setAsk(false);
              router.push('/business' as any);
            }}
          />
        </View>
      </PremiumBottomSheet>
    </>
  );
}
