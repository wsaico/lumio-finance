import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import { HelpCircle } from 'lucide-react-native';
import { PremiumBottomSheet } from '@/components/ui/PremiumBottomSheet';
import { HELP_CONTENT, type HelpEntry, type HelpModule } from '@/lib/help-content';
import { triggerHaptic } from '@/lib/haptics';
import { useAppTheme } from '@/theme/ThemeProvider';

// El orden importa: gana el primer prefijo que coincide. Inicio tiene su propio "?".
const ROUTES: [string, HelpModule][] = [
  ['/transactions', 'transactions'],
  ['/accounts', 'accounts'],
  ['/business', 'business'],
  ['/budgets', 'budgets'],
  ['/savings-goals', 'goals'],
  ['/subscriptions', 'subscriptions'],
  ['/loans', 'loans'],
  ['/planning', 'planning'],
  ['/analysis', 'analysis'],
  ['/reports', 'reports'],
  ['/pending', 'pending'],
  ['/memory', 'memory'],
  ['/chat', 'chat'],
  ['/exchange-rates', 'rates'],
  ['/settings', 'settings'],
];

/** "?" del módulo actual. No pinta nada si la pantalla no tiene ayuda. */
export function ModuleHelp({ color, background }: { color?: string; background?: string }) {
  const theme = useAppTheme();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const match = ROUTES.find(([prefix]) => pathname?.startsWith(prefix));
  if (!match) return null;
  const help: HelpEntry = HELP_CONTENT[match[1]];

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ayuda: ${help.title}`}
        onPress={() => {
          triggerHaptic('light');
          setOpen(true);
        }}
        style={{
          width: 38,
          height: 38,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: background ?? theme.muted,
        }}
      >
        <HelpCircle size={18} color={color ?? theme.text} />
      </Pressable>
      <PremiumBottomSheet open={open} onClose={() => setOpen(false)} title={help.title}>
        <View style={{ gap: 10, padding: 4 }}>
          {help.lines.map((line) => (
            <Text key={line} style={{ color: theme.text, fontFamily: theme.font('500'), fontSize: theme.sp(14) }}>
              {line}
            </Text>
          ))}
          {help.videoUrl ? (
            <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(help.videoUrl!)}>
              <Text style={{ color: theme.brand, fontFamily: theme.font('800') }}>Ver video</Text>
            </Pressable>
          ) : (
            <Text style={{ color: theme.textMuted, fontFamily: theme.font('500'), fontSize: theme.sp(12) }}>
              Pronto habrá un video aquí.
            </Text>
          )}
        </View>
      </PremiumBottomSheet>
    </>
  );
}
