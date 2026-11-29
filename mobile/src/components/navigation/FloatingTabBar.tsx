import { Pressable, Text, View } from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRightLeft, Home, LayoutGrid, Wallet } from 'lucide-react-native';
import { GradientFill } from '@/components/ui/kit';
import { CaptureBar } from '@/components/capture/CaptureBar';
import { triggerHaptic } from '@/lib/haptics';
import { useSettingsStore } from '@/stores/settings-store';
import { useAppTheme } from '@/theme/ThemeProvider';

const TABS = [
  { label: 'Inicio', href: '/(tabs)', match: '/', Icon: Home },
  { label: 'Movimientos', href: '/(tabs)/transactions', match: '/transactions', Icon: ArrowRightLeft },
  { label: 'Cuentas', href: '/(tabs)/accounts', match: '/accounts', Icon: Wallet },
  { label: 'Más', href: '/(tabs)/explore', match: '/explore', Icon: LayoutGrid },
] as const;

/**
 * Barra de captura y pestañas. Ocupan su propio espacio (no flotan sobre el
 * contenido), así ninguna pantalla queda tapada.
 */
export function FloatingTabBar() {
  const theme = useAppTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const leftHanded = useSettingsStore((s) => s.leftHandedMode);
  const tabs = leftHanded ? [...TABS].reverse() : TABS;

  return (
    <View style={{ backgroundColor: theme.bg, gap: 8, paddingTop: 6 }}>
      <CaptureBar />
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: theme.card,
          borderTopWidth: 1,
          borderTopColor: theme.border,
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, 10),
        }}
      >
        {tabs.map(({ label, href, match, Icon }) => {
          const active = match === '/' ? pathname === '/' : Boolean(pathname?.startsWith(match));
          return (
            <Pressable
              key={label}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                triggerHaptic('selection');
                router.push(href as any);
              }}
              style={{ flex: 1, alignItems: 'center', gap: 2 }}
            >
              <View
                style={{
                  width: 56,
                  height: 30,
                  borderRadius: 999,
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                {active ? <GradientFill colors={theme.brandGradient} /> : null}
                <View style={{ zIndex: 1 }}>
                  <Icon size={21} color={active ? '#FFFFFF' : theme.textMuted} strokeWidth={active ? 2.5 : 1.9} />
                </View>
              </View>
              <Text
                numberOfLines={1}
                style={{
                  color: active ? theme.text : theme.textMuted,
                  fontFamily: theme.font(active ? '800' : '600'),
                  fontSize: 11,
                }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
