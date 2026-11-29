/** Piezas del diseño nuevo, las mismas en todas las pantallas (igual que la web). */
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { safeGoBack } from '@/lib/navigation';
import { triggerHaptic } from '@/lib/haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { ModuleHelp } from '@/components/ui/ModuleHelp';
import { useAppTheme } from '@/theme/ThemeProvider';

export const RADIUS_CARD = 28;

export function ScreenHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingTop: Math.max(insets.top, 12) + 6,
        paddingBottom: 10,
      }}
    >
      <IconButton label="Volver" onPress={() => safeGoBack(router, '/(tabs)')}>
        <ArrowLeft size={19} color={theme.text} />
      </IconButton>
      <Text
        accessibilityRole="header"
        style={{ flex: 1, color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(20) }}
      >
        {title}
      </Text>
      {right}
      <ModuleHelp />
    </View>
  );
}

export function IconButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.card,
        borderWidth: 1,
        borderColor: theme.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: RADIUS_CARD,
          padding: 18,
          gap: 14,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Label({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const theme = useAppTheme();
  return (
    <Text
      style={[
        {
          color: theme.textMuted,
          fontFamily: theme.font('800'),
          fontSize: 11,
          letterSpacing: 0.8,
          textTransform: 'uppercase',
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/** Relleno degradado detrás del contenido de una pestaña o ficha activa. */
export function GradientFill({ colors }: { colors: [string, string] }) {
  return (
    <LinearGradient
      colors={colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
    />
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: React.ReactNode;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      onPress={() => {
        triggerHaptic('selection');
        onPress();
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 999,
        borderWidth: 1,
        overflow: 'hidden',
        backgroundColor: theme.card,
        borderColor: selected ? 'transparent' : theme.border,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      {selected ? <GradientFill colors={theme.brandGradient} /> : null}
      {icon ? <View style={{ zIndex: 1 }}>{icon}</View> : null}
      <Text style={{ color: selected ? '#FFFFFF' : theme.text, fontFamily: theme.font('700'), fontSize: 12.5 }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function PillButton({
  label,
  onPress,
  icon,
  variant = 'primary',
  loading,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: React.ReactNode;
  variant?: 'primary' | 'outline' | 'soft';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useAppTheme();
  const color = variant === 'primary' ? '#FFFFFF' : variant === 'soft' ? theme.brand : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        {
          height: 50,
          borderRadius: 25,
          paddingHorizontal: 18,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          borderWidth: 1,
          backgroundColor:
            variant === 'primary' ? theme.brand : variant === 'soft' ? theme.brandSoft : theme.card,
          borderColor: variant === 'outline' ? theme.border : 'transparent',
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={color} /> : icon}
      <Text numberOfLines={1} style={{ color, fontFamily: theme.font('800'), fontSize: 13.5 }}>
        {label}
      </Text>
    </Pressable>
  );
}
