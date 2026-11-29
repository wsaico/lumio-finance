import { BRAND_ORANGE, BRAND_ORANGE_UI } from '@/lib/brand';
export { ACCENT_COLORS } from '@/lib/brand';

// Naranja de interfaz y su degradado hacia el naranja de marca
export const CORAL_ACCENT = BRAND_ORANGE_UI;
export const CORAL_ACCENT_END = BRAND_ORANGE;

export const FONT_OPTIONS = [
  { name: 'Outfit', description: 'Suave, moderno y redondeado' },
  { name: 'Inter', description: 'Clara y muy legible' },
  { name: 'Plus Jakarta Sans', description: 'Elegante y amigable' },
  { name: 'Montserrat', description: 'Firme y geométrica' },
] as const;

export function resolveRNFontFamily(fontName: string, weight: '400' | '500' | '600' | '700' | '800' = '600'): string {
  const suffixMap: Record<string, string> = {
    '400': 'Regular',
    '500': 'Medium',
    '600': 'SemiBold',
    '700': 'Bold',
    '800': 'ExtraBold',
  };
  const suffix = suffixMap[weight] || 'SemiBold';
  if (fontName === 'Inter') return `Inter_${weight}${suffix}`;
  if (fontName === 'Plus Jakarta Sans') return `PlusJakartaSans_${weight}${suffix}`;
  if (fontName === 'Montserrat') return `Montserrat_${weight}${suffix}`;
  return `Outfit_${weight}${suffix}`;
}
