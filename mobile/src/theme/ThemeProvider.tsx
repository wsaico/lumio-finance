import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useSettingsStore, type IconStyle, type MotionMode } from '@/stores/settings-store';
import { CORAL_ACCENT, CORAL_ACCENT_END, resolveRNFontFamily } from '@/lib/appearance';
import { BRAND_BLUE, BRAND_ORANGE, BRAND_TINTS } from '@/lib/brand';

/** Los fondos suaves en versión oscura: los mismos tonos que la web en modo oscuro */
const DARK_TINTS: Record<keyof typeof BRAND_TINTS, string> = {
  blue: '#13254D',
  peach: '#2B1A12',
  aqua: '#0F2A2F',
  sand: '#231F18',
  cream: '#27230F',
};
import { alphaHex, darkenHex, lightenHex, mixHex } from '@/lib/color-math';

export interface KolqiTheme {
  isDark: boolean;
  brand: string;
  brandLight: string;
  brandDark: string;
  brandSoft: string;
  heroGradient: [string, string, string];
  coral: string;
  coralEnd: string;
  coralSoft: string;
  coralGradient: [string, string];
  /** Pestañas activas: azul y naranja de marca */
  brandGradient: [string, string];
  /** Fondos suaves de secciones e insignias */
  tints: Record<keyof typeof BRAND_TINTS, string>;
  /** Texto legible sobre los fondos suaves (durazno, crema…) en claro y en oscuro */
  onTint: string;
  bg: string;
  card: string;
  elevated: string;
  muted: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  transfer: string;
  transferSoft: string;
  warning: string;
  warningSoft: string;
  iconStyle: IconStyle;
  iconRadius: number;
  fontFamily: string;
  fontScale: number;
  motion: MotionMode;
  highContrast: boolean;
  materialYou: boolean;
  sp: (size: number) => number;
  font: (weight?: '400' | '500' | '600' | '700' | '800') => string;
}

const ThemeContext = createContext<KolqiTheme | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const {
    themeMode,
    accentColor,
    hasCustomAccent,
    materialYou,
    highContrast,
    iconStyle,
    fontFamily,
    fontScale,
    motionMode,
  } = useSettingsStore();

  const theme = useMemo<KolqiTheme>(() => {
    const isDark =
      themeMode === 'dark' || (themeMode === 'system' && systemScheme === 'dark');
    // Solo manda el color guardado si el usuario lo eligió él
    const chosen = hasCustomAccent ? accentColor : BRAND_BLUE;
    // El azul de marca es muy oscuro sobre fondo negro: se aclara
    const brand = isDark ? lightenHex(chosen, 0.35) : chosen;
    const brandLight = lightenHex(brand, 0.22);
    const brandDark = darkenHex(brand, 0.24);
    const brandSoft = alphaHex(brand, isDark ? 0.2 : 0.11);

    // Oscuro: azul noche de la marca (igual que la web), no gris
    const heroGradient: [string, string, string] = isDark
      ? [mixHex(chosen, '#13254D', 0.55), mixHex(chosen, '#0F1C3D', 0.4), '#0D1830']
      : [lightenHex(brand, 0.1), brand, darkenHex(brand, 0.18)];

    const baseBg = isDark ? '#0A1020' : '#F5F6FB';
    const baseCard = isDark ? '#111A2E' : '#FFFFFF';
    const baseElevated = isDark ? '#141E34' : '#FFFFFF';
    const baseMuted = isDark ? '#18223A' : '#ECEFF8';

    const bg = materialYou
      ? mixHex(brand, baseBg, isDark ? 0.11 : 0.055)
      : baseBg;
    const card = materialYou
      ? mixHex(brand, baseCard, isDark ? 0.08 : 0.025)
      : baseCard;
    const elevated = materialYou
      ? mixHex(brand, baseElevated, isDark ? 0.1 : 0.035)
      : baseElevated;
    const muted = materialYou
      ? mixHex(brand, baseMuted, isDark ? 0.15 : 0.085)
      : baseMuted;

    const border = highContrast
      ? isDark
        ? 'rgba(255,255,255,0.24)'
        : '#CBD5E1'
      : materialYou
        ? alphaHex(brand, isDark ? 0.28 : 0.18)
        : isDark
          ? 'rgba(148,163,184,0.14)'
          : alphaHex(brand, 0.09);

    const text = highContrast
      ? isDark
        ? '#FFFFFF'
        : '#09090B'
      : isDark
        ? '#E8EDF7'
        : '#18192B';

    const textSecondary = highContrast
      ? isDark
        ? '#E2E8F0'
        : '#1E293B'
      : isDark
        ? '#C3CCDD'
        : '#475569';

    const textMuted = highContrast
      ? isDark
        ? '#CBD5E1'
        : '#334155'
      : isDark
        ? '#93A0BA'
        : '#7C829B';

    const iconRadius =
      iconStyle === 'circle' ? 999 : iconStyle === 'soft' ? 10 : 16;

    const scaleFactor = (fontScale || 100) / 100;

    return {
      isDark,
      brand,
      brandLight,
      brandDark,
      brandSoft,
      heroGradient,
      coral: CORAL_ACCENT,
      coralEnd: CORAL_ACCENT_END,
      coralSoft: alphaHex(CORAL_ACCENT, isDark ? 0.2 : 0.12),
      coralGradient: [CORAL_ACCENT, CORAL_ACCENT_END],
      brandGradient: [brand, BRAND_ORANGE],
      // En oscuro los fondos suaves pasan a su par oscuro (antes quedaban cajas claras)
      tints: isDark ? DARK_TINTS : BRAND_TINTS,
      onTint: isDark ? '#FFB08A' : '#7A2E00',
      bg,
      card,
      elevated,
      muted,
      border,
      text,
      textSecondary,
      textMuted,
      income: '#10B981',
      incomeSoft: alphaHex('#10B981', isDark ? 0.18 : 0.11),
      expense: '#F43F5E',
      expenseSoft: alphaHex('#F43F5E', isDark ? 0.18 : 0.11),
      transfer: '#2A5BD0',
      transferSoft: alphaHex('#2A5BD0', isDark ? 0.18 : 0.11),
      warning: '#F59E0B',
      warningSoft: alphaHex('#F59E0B', isDark ? 0.18 : 0.12),
      iconStyle,
      iconRadius,
      fontFamily,
      fontScale,
      motion: motionMode,
      highContrast,
      materialYou,
      sp: (size: number) => Math.round(size * scaleFactor * 10) / 10,
      font: (weight = '600') => resolveRNFontFamily(fontFamily, weight),
    };
  }, [
    themeMode,
    systemScheme,
    accentColor,
    hasCustomAccent,
    materialYou,
    highContrast,
    iconStyle,
    fontFamily,
    fontScale,
    motionMode,
  ]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): KolqiTheme {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used inside ThemeProvider');
  }
  return ctx;
}
