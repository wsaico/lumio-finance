import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Camera, ChevronRight, Inbox, MessageCircle, Mic, PencilLine } from 'lucide-react-native';
import { Card, Label } from '@/components/ui/kit';
import { useEmailPending } from '@/hooks/useEmailPending';
import { triggerHaptic } from '@/lib/haptics';
import { useSettingsStore } from '@/stores/settings-store';
import { useAppTheme } from '@/theme/ThemeProvider';

/** Registro rápido de Inicio: dictar, chat, escanear y escribir, más los pendientes del correo. */
export function HomeShortcuts() {
  const theme = useAppTheme();
  const router = useRouter();
  const scanEnabled = useSettingsStore((s) => s.enableAIReceiptScanning);
  const { data } = useEmailPending();
  const pending = data?.pending?.length || 0;

  const go = (href: string) => {
    triggerHaptic('selection');
    router.push(href as any);
  };

  const actions = [
    { label: 'Dictar', Icon: Mic, href: '/transactions/new?capture=voice', primary: true },
    { label: 'Chat', Icon: MessageCircle, href: '/chat' },
    ...(scanEnabled ? [{ label: 'Escanear', Icon: Camera, href: '/transactions/new?capture=scan' }] : []),
    { label: 'Manual', Icon: PencilLine, href: '/transactions/new' },
  ];

  return (
    <View style={{ gap: 12 }}>
      <Card>
        <Label>Registrar</Label>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {actions.map(({ label, Icon, href, primary }) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => go(href)}
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}
            >
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: primary ? theme.brand : theme.brandSoft,
                }}
              >
                <Icon size={23} color={primary ? '#FFFFFF' : theme.brand} />
              </View>
              <Text style={{ color: theme.text, fontFamily: theme.font('700'), fontSize: 12 }}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      {pending > 0 ? (
        <Pressable accessibilityRole="button" onPress={() => go('/pending')}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', borderColor: theme.brand }}>
            <Inbox size={20} color={theme.brand} />
            <Text style={{ flex: 1, color: theme.text, fontFamily: theme.font('800'), fontSize: 13.5 }}>
              {pending} {pending === 1 ? 'gasto' : 'gastos'} por aprobar
            </Text>
            <ChevronRight size={18} color={theme.textMuted} />
          </Card>
        </Pressable>
      ) : null}
    </View>
  );
}
