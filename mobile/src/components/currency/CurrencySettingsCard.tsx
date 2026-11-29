import { useState } from 'react';
import { Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import { PremiumBottomSheet } from '@/components/ui/PremiumBottomSheet';
import { useEnabledCurrencies } from '@/hooks/useEnabledCurrencies';
import { CURRENCIES } from '@/lib/currencies';
import { triggerHaptic } from '@/lib/haptics';
import { useAppTheme } from '@/theme/ThemeProvider';

/** Monedas activas del usuario y "Habilitar moneda". Mismo dato que en la web. */
export function CurrencySettingsCard() {
  const theme = useAppTheme();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const { base, enabled, ready, save } = useEnabledCurrencies();
  const query = search.trim().toLowerCase();
  const list = CURRENCIES.filter((c) => `${c.code} ${c.name} ${c.region}`.toLowerCase().includes(query));
  const text = { color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(13) };
  const muted = { color: theme.textMuted, fontFamily: theme.font('500'), fontSize: theme.sp(11.5) };

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      {enabled.map((code) => (
        <View key={code} style={{ borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: theme.brandSoft }}>
          <Text style={[text, { color: theme.brand }]}>{code}</Text>
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Habilitar moneda"
        onPress={() => {
          triggerHaptic('light');
          setOpen(true);
        }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          borderRadius: 999,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: theme.brand,
          paddingHorizontal: 14,
          paddingVertical: 8,
        }}
      >
        <Plus size={15} color={theme.brand} />
        <Text style={[text, { color: theme.brand }]}>Habilitar moneda</Text>
      </Pressable>

      <PremiumBottomSheet open={open} onClose={() => setOpen(false)} title="Habilitar moneda">
        <View style={{ gap: 8, padding: 4 }}>
          <TextInput
            accessibilityLabel="Buscar moneda"
            value={search}
            onChangeText={setSearch}
            placeholder="Buscar por país o código"
            placeholderTextColor={theme.textMuted}
            style={{ height: 44, borderRadius: 22, paddingHorizontal: 16, backgroundColor: theme.muted, color: theme.text }}
          />
          {save.isError ? <Text style={[muted, { color: theme.expense }]}>No se pudo guardar la moneda.</Text> : null}
          <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
            {list.map((c) => (
              <View key={c.code} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                <Text style={[text, { width: 40 }]}>{c.code}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={text}>{c.name}</Text>
                  <Text style={muted}>{c.code === base ? 'Tu moneda principal' : c.region}</Text>
                </View>
                <Switch
                  accessibilityLabel={c.name}
                  value={enabled.includes(c.code)}
                  disabled={!ready || c.code === base || save.isPending}
                  onValueChange={(on) => {
                    const next = on ? [...enabled, c.code] : enabled.filter((code) => code !== c.code);
                    if (next.length <= 10) save.mutate(next);
                  }}
                  trackColor={{ true: theme.brand, false: theme.border }}
                />
              </View>
            ))}
          </ScrollView>
        </View>
      </PremiumBottomSheet>
    </View>
  );
}
