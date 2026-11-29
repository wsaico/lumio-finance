import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, Contrast, Hand, Layers, Moon, Palette, Sun, Type } from 'lucide-react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { SettingsGroup, SettingsRow, SettingsSwitch } from './SettingsShared';
import { ChoiceRow } from './ChoiceRow';
import { useSettingsStore, type IconStyle, type MotionMode, type ProgressBarStyle, type ThemeMode } from '@/stores/settings-store';
import { ACCENT_COLORS, FONT_OPTIONS } from '@/lib/appearance';
import { GROUPS, SETTINGS } from '@/lib/settings-catalog';
import { alphaHex } from '@/lib/color-math';
import { triggerHaptic } from '@/lib/haptics';

const SCALES = [90, 95, 100, 105, 110, 115];
const THEME_ICONS = { system: Layers, light: Sun, dark: Moon };

/** Tema y estilo: mismos grupos, nombres y opciones que en la web (lib/settings-catalog). */
export function AppearanceSection() {
  const theme = useAppTheme();
  const store = useSettingsStore();
  // Sin color propio manda el de la marca: se marca el primero
  const currentAccent = store.hasCustomAccent ? store.accentColor : ACCENT_COLORS[0].value;
  const label = { color: theme.text, fontFamily: theme.font('700'), fontSize: theme.sp(13.5) };
  const hint = { color: theme.textMuted, fontFamily: theme.font('500'), fontSize: theme.sp(11.5) };

  return (
    <View style={{ gap: 18 }}>
      <SettingsGroup title={GROUPS.look}>
        <ChoiceRow
          title={SETTINGS.theme.title}
          description={SETTINGS.theme.description}
          options={SETTINGS.theme.options}
          value={store.themeMode}
          icons={THEME_ICONS}
          onChange={(v) => store.setThemeMode(v as ThemeMode)}
        />
        <View style={[styles.padded, { borderTopWidth: 1, borderTopColor: theme.border }]}>
          <View style={styles.header}>
            <Palette size={15} color={theme.brand} />
            <Text style={label}>{SETTINGS.accent.title}</Text>
          </View>
          <Text style={[hint, { marginBottom: 10 }]}>{SETTINGS.accent.description}</Text>
          <View style={styles.swatchRow}>
            {ACCENT_COLORS.map((c) => {
              const active = currentAccent.toLowerCase() === c.value.toLowerCase();
              return (
                <Pressable
                  key={c.value}
                  accessibilityRole="button"
                  accessibilityLabel={c.name}
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    triggerHaptic('selection');
                    store.setAccentColor(c.value, true);
                  }}
                >
                  <View
                    style={[
                      styles.swatch,
                      { backgroundColor: c.value, borderColor: active ? theme.text : 'transparent', transform: [{ scale: active ? 1.1 : 1 }] },
                    ]}
                  >
                    {active ? <Check size={15} color="#FFFFFF" strokeWidth={3} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
        <SettingsRow
          Icon={Palette}
          title={SETTINGS.materialYou.title}
          description={SETTINGS.materialYou.description}
          right={<SettingsSwitch value={store.materialYou} onValueChange={store.setMaterialYou} />}
        />
        <SettingsRow
          Icon={Contrast}
          title={SETTINGS.highContrast.title}
          description={SETTINGS.highContrast.description}
          right={<SettingsSwitch value={store.highContrast} onValueChange={store.setHighContrast} />}
          isLast
        />
      </SettingsGroup>

      <SettingsGroup title={GROUPS.style}>
        <ChoiceRow
          title={SETTINGS.iconStyle.title}
          description={SETTINGS.iconStyle.description}
          options={SETTINGS.iconStyle.options}
          value={store.iconStyle}
          onChange={(v) => store.setIconStyle(v as IconStyle)}
        />
        <ChoiceRow
          title={SETTINGS.progressBarStyle.title}
          description={SETTINGS.progressBarStyle.description}
          options={SETTINGS.progressBarStyle.options}
          value={store.progressBarStyle}
          onChange={(v) => store.setProgressBarStyle(v as ProgressBarStyle)}
          bordered
        />
        <SettingsRow
          Icon={Hand}
          title={SETTINGS.leftHandedMode.title}
          description={SETTINGS.leftHandedMode.description}
          right={<SettingsSwitch value={store.leftHandedMode} onValueChange={store.setLeftHandedMode} />}
          isLast
        />
      </SettingsGroup>

      <SettingsGroup title={GROUPS.text}>
        <View style={styles.padded}>
          <View style={styles.header}>
            <Type size={15} color={theme.brand} />
            <Text style={label}>{SETTINGS.fontFamily.title}</Text>
          </View>
          <Text style={[hint, { marginBottom: 8 }]}>{SETTINGS.fontFamily.description}</Text>
          <View style={{ gap: 8 }}>
            {FONT_OPTIONS.map((f) => {
              const active = store.fontFamily === f.name;
              return (
                <Pressable
                  key={f.name}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => store.setFontFamily(f.name)}
                  style={[
                    styles.fontRow,
                    { backgroundColor: active ? alphaHex(theme.brand, 0.12) : theme.muted, borderColor: active ? theme.brand : theme.border },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.text, fontFamily: theme.font('700'), fontSize: 14 }}>{f.name}</Text>
                    <Text style={{ color: theme.textMuted, fontSize: 11.5 }}>{f.description}</Text>
                  </View>
                  {active ? <Check size={16} color={theme.brand} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={[styles.padded, { borderTopWidth: 1, borderTopColor: theme.border }]}>
          <Text style={label}>
            {SETTINGS.fontScale.title} · {store.fontScale}%
          </Text>
          <Text style={[hint, { marginBottom: 8 }]}>{SETTINGS.fontScale.description}</Text>
          <View style={styles.scaleRow}>
            {SCALES.map((s) => {
              const active = store.fontScale === s;
              return (
                <Pressable
                  key={s}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => store.setFontScale(s)}
                  style={[styles.scaleChip, { backgroundColor: active ? theme.brand : theme.muted, borderColor: active ? theme.brand : theme.border }]}
                >
                  <Text style={{ color: active ? '#FFFFFF' : theme.text, fontFamily: theme.font('700'), fontSize: 11.5 }}>{s}%</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <ChoiceRow
          title={SETTINGS.motionMode.title}
          description={SETTINGS.motionMode.description}
          options={SETTINGS.motionMode.options}
          value={store.motionMode}
          onChange={(v) => store.setMotionMode(v as MotionMode)}
          bordered
        />
      </SettingsGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  padded: { padding: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  fontRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 14, borderWidth: 1 },
  scaleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  scaleChip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
});
