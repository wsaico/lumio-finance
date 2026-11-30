import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Keyboard, MessageCircle, Mic, ScanLine } from 'lucide-react-native';
import { alphaHex } from '@/lib/color-math';
import { triggerHaptic } from '@/lib/haptics';
import { useSettingsStore } from '@/stores/settings-store';
import { useAppTheme } from '@/theme/ThemeProvider';
import { VoiceQuickSheet } from './VoiceQuickSheet';

/** Barra de captura: dictar, escribir, escanear y chat. Siempre en el mismo sitio. */
export function CaptureBar() {
  const theme = useAppTheme();
  const router = useRouter();
  const scanEnabled = useSettingsStore((s) => s.enableAIReceiptScanning);
  const [dictating, setDictating] = useState(false);

  const go = (href: string) => {
    triggerHaptic('medium');
    router.push(href as any);
  };

  const actions = [
    { label: 'Escribir', Icon: Keyboard, href: '/transactions/new' },
    ...(scanEnabled ? [{ label: 'Escanear', Icon: ScanLine, href: '/transactions/new?capture=scan' }] : []),
    { label: 'Chat', Icon: MessageCircle, href: '/chat' },
  ];

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginHorizontal: 12,
        padding: 6,
        paddingRight: 8,
        borderRadius: 999,
        backgroundColor: theme.card,
        borderWidth: 1,
        borderColor: alphaHex(theme.brand, 0.4),
        shadowColor: theme.brand,
        shadowOpacity: 0.18,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dictar un gasto"
        onPress={() => {
          triggerHaptic('medium');
          setDictating(true);
        }}
        style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: pressed ? 0.7 : 1 })}
      >
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 24,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.coral,
          }}
        >
          <Mic size={22} color="#FFFFFF" />
        </View>
        <Text numberOfLines={1} style={{ flex: 1, color: theme.text, fontFamily: theme.font('800'), fontSize: 13.5 }}>
          Dicta un gasto
        </Text>
      </Pressable>

      {actions.map(({ label, Icon, href }) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => go(href)}
          style={({ pressed }) => ({ width: 54, alignItems: 'center', gap: 2, opacity: pressed ? 0.6 : 1 })}
        >
          <Icon size={21} color={theme.text} />
          <Text numberOfLines={1} style={{ color: theme.textMuted, fontFamily: theme.font('700'), fontSize: 10.5 }}>
            {label}
          </Text>
        </Pressable>
      ))}
      <VoiceQuickSheet open={dictating} onClose={() => setDictating(false)} />
    </View>
  );
}
