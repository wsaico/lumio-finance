import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { triggerHaptic } from '@/lib/haptics';
import type { Option } from '@/lib/settings-catalog';

/** Un ajuste con pocas opciones a la vista: título, descripción y botones. */
export function ChoiceRow({
  title,
  description,
  options,
  value,
  onChange,
  icons,
  bordered = false,
}: {
  title: string;
  description?: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  icons?: Record<string, React.ComponentType<{ size?: number; color?: string }>>;
  bordered?: boolean;
}) {
  const theme = useAppTheme();
  return (
    <View style={[styles.wrap, bordered ? { borderTopWidth: 1, borderTopColor: theme.border } : null]}>
      <Text style={{ color: theme.text, fontFamily: theme.font('700'), fontSize: theme.sp(13.5) }}>{title}</Text>
      {description ? (
        <Text style={{ color: theme.textMuted, fontFamily: theme.font('500'), fontSize: theme.sp(11.5) }}>{description}</Text>
      ) : null}
      <View style={styles.row} accessibilityRole="radiogroup">
        {options.map((opt) => {
          const active = value === opt.value;
          const Icon = icons?.[opt.value];
          return (
            <Pressable
              key={opt.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${title}: ${opt.label}`}
              onPress={() => {
                triggerHaptic('selection');
                onChange(opt.value);
              }}
              style={[
                styles.choice,
                { backgroundColor: active ? theme.brand : theme.muted, borderColor: active ? theme.brand : theme.border },
              ]}
            >
              {Icon ? <Icon size={14} color={active ? '#FFFFFF' : theme.textSecondary} /> : null}
              <Text
                numberOfLines={1}
                style={{ color: active ? '#FFFFFF' : theme.text, fontFamily: theme.font('700'), fontSize: theme.sp(12) }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 14, gap: 3 },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  choice: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
});
