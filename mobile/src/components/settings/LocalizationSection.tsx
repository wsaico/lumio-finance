import { ConfirmAlertModal } from '@/components/alerts/ConfirmAlertModal';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeftRight, Check, Clock, DollarSign, Globe, Hash } from 'lucide-react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { PremiumBottomSheet } from '@/components/ui/PremiumBottomSheet';
import { SettingsGroup, SettingsRow } from './SettingsShared';
import { useSettingsStore } from '@/stores/settings-store';
import { useUser } from '@/hooks/useUser';
import { apiPatch } from '@/lib/api-client';
import { COMMON_TIMEZONES, REGIONS, getRegionByCountry, type RegionInfo } from '@/lib/regions';
import { CURRENCIES, getCurrencyName, getCurrencySymbol } from '@/lib/currencies';
import { formatMoneyValue } from '@/lib/format';
import { alphaHex } from '@/lib/color-math';
import { showAppToast } from '@/stores/toast-store';

const FORMATS = ['1,234.56', '1.234,56'] as const;
const SAMPLE = 1234.56;

export function LocalizationSection() {
  const theme = useAppTheme();
  const router = useRouter();
  const { mutateProfile } = useUser();
  const store = useSettingsStore();

  const [picker, setPicker] = useState<'COUNTRY' | 'CURRENCY' | 'TIMEZONE' | 'FORMAT' | null>(null);
  const [currencyAsk, setCurrencyAsk] = useState<string | null>(null);
  const currentRegion = getRegionByCountry(store.countryCode);
  const base = store.currencyCode;
  const sample = (format: string, code = base) => formatMoneyValue(SAMPLE, code, format);

  // La zona actual siempre aparece, aunque no esté entre las comunes
  const timezones = COMMON_TIMEZONES.some((tz) => tz.value === store.timezone)
    ? COMMON_TIMEZONES
    : [{ value: store.timezone, label: store.timezone }, ...COMMON_TIMEZONES];
  const timezoneLabel = timezones.find((tz) => tz.value === store.timezone)?.label || store.timezone;

  /** Guarda primero en el servidor; si falla, la pantalla no muestra un cambio que no existe. */
  const save = async (payload: Record<string, string>, apply: () => void, okTitle: string) => {
    try {
      await apiPatch('/api/user/preferences', payload);
      apply();
      mutateProfile();
      showAppToast.success({ title: okTitle });
      return true;
    } catch (err: any) {
      showAppToast.error({ title: 'No se pudo guardar', description: err?.message });
      return false;
    }
  };

  const pickCountry = async (region: RegionInfo) => {
    setPicker(null);
    const ok = await save(
      { country_code: region.code, timezone: region.timezone, number_format: region.numberFormat },
      () => {
        store.setCountryCode(region.code);
        store.setTimezone(region.timezone);
        store.setNumberFormat(region.numberFormat);
      },
      `Región: ${region.name}`
    );
    // La moneda no cambia sola: los montos ya registrados no se convierten
    if (ok && region.currencyCode !== base) setCurrencyAsk(region.currencyCode);
  };

  const rowStyle = (active: boolean) => [
    styles.pickRow,
    { backgroundColor: active ? alphaHex(theme.brand, 0.12) : theme.muted, borderColor: active ? theme.brand : theme.border },
  ];
  const strong = { color: theme.text, fontFamily: theme.font('700'), fontSize: 14 };
  const muted = { color: theme.textMuted, fontFamily: theme.font('500'), fontSize: 11.5 };

  return (
    <View style={{ gap: 18 }}>
      <ConfirmAlertModal
        open={Boolean(currencyAsk)}
        onOpenChange={(open) => !open && setCurrencyAsk(null)}
        variant="info"
        title={`¿Usar ${currencyAsk ? getCurrencyName(currencyAsk) : ''} como moneda principal?`}
        description={`Hoy es ${getCurrencyName(base)} (${base}). Tus resúmenes se mostrarán en ${currencyAsk}. Los montos que ya registraste conservan su moneda; no se convierten.`}
        confirmLabel={`Cambiar a ${currencyAsk}`}
        onConfirm={async () => {
          const code = currencyAsk!;
          setCurrencyAsk(null);
          await save({ base_currency: code }, () => store.setCurrencyCode(code), `Moneda principal: ${code}`);
        }}
      />
      <SettingsGroup title="Región y moneda principal">
        <SettingsRow
          Icon={Globe}
          title="País o región"
          description={`${currentRegion.name} · moneda local ${currentRegion.currencyCode}`}
          onPress={() => setPicker('COUNTRY')}
        />
        <SettingsRow
          Icon={DollarSign}
          title="Moneda principal"
          description={`${getCurrencyName(base)} · tus resúmenes se muestran en ${base}`}
          onPress={() => setPicker('CURRENCY')}
          right={
            <View style={[styles.badge, { backgroundColor: theme.brandSoft }]}>
              <Text style={{ color: theme.brand, fontFamily: theme.font('800'), fontSize: 12 }}>{base}</Text>
            </View>
          }
        />
        <SettingsRow Icon={Clock} title="Zona horaria" description={timezoneLabel} onPress={() => setPicker('TIMEZONE')} />
        <SettingsRow
          Icon={Hash}
          title="Formato numérico"
          description="Cómo se escriben miles y decimales"
          onPress={() => setPicker('FORMAT')}
          right={
            <View style={[styles.badge, { backgroundColor: theme.muted }]}>
              <Text style={{ color: theme.text, fontFamily: theme.font('700'), fontSize: 12 }}>{sample(store.numberFormat)}</Text>
            </View>
          }
          isLast
        />
      </SettingsGroup>

      <SettingsGroup title="Tasas de cambio">
        <SettingsRow
          Icon={ArrowLeftRight}
          title="Conversor y tipos de cambio"
          description="Consulta tasas en vivo y personaliza conversiones"
          onPress={() => router.push('/exchange-rates' as any)}
          isLast
        />
      </SettingsGroup>

      <PremiumBottomSheet
        open={Boolean(picker)}
        onClose={() => setPicker(null)}
        title={
          picker === 'COUNTRY'
            ? 'Seleccionar país'
            : picker === 'CURRENCY'
              ? 'Moneda principal'
              : picker === 'FORMAT'
                ? 'Formato numérico'
                : 'Zona horaria'
        }
      >
        <View style={{ gap: 8, paddingBottom: 14 }}>
          {picker === 'COUNTRY' &&
            REGIONS.map((r) => {
              const active = store.countryCode === r.code;
              return (
                <Pressable key={r.code} accessibilityRole="button" onPress={() => pickCountry(r)} style={rowStyle(active)}>
                  <View style={{ flex: 1 }}>
                    <Text style={strong}>{r.name}</Text>
                    <Text style={muted}>
                      {getCurrencyName(r.currencyCode)} ({getCurrencySymbol(r.currencyCode)}) · {r.numberFormat}
                    </Text>
                  </View>
                  {active ? <Check size={16} color={theme.brand} /> : null}
                </Pressable>
              );
            })}

          {picker === 'CURRENCY' &&
            CURRENCIES.map((c) => {
              const active = base === c.code;
              return (
                <Pressable
                  key={c.code}
                  accessibilityRole="button"
                  onPress={() => {
                    setPicker(null);
                    if (!active) setCurrencyAsk(c.code);
                  }}
                  style={rowStyle(active)}
                >
                  <Text style={{ color: theme.brand, fontFamily: theme.font('800'), fontSize: 15, width: 48 }}>{c.code}</Text>
                  <Text style={{ flex: 1, color: theme.text, fontFamily: theme.font('600'), fontSize: 13.5 }}>
                    {c.name} ({c.symbol})
                  </Text>
                  {active ? <Check size={16} color={theme.brand} /> : null}
                </Pressable>
              );
            })}

          {picker === 'FORMAT' &&
            FORMATS.map((format) => {
              const active = store.numberFormat === format;
              return (
                <Pressable
                  key={format}
                  accessibilityRole="button"
                  onPress={async () => {
                    setPicker(null);
                    if (!active) await save({ number_format: format }, () => store.setNumberFormat(format), 'Formato numérico guardado');
                  }}
                  style={rowStyle(active)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[strong, { fontVariant: ['tabular-nums'] }]}>{sample(format)}</Text>
                    <Text style={muted}>
                      {format === '1,234.56' ? 'Miles con coma, decimales con punto' : 'Miles con punto, decimales con coma'}
                    </Text>
                  </View>
                  {active ? <Check size={16} color={theme.brand} /> : null}
                </Pressable>
              );
            })}

          {picker === 'TIMEZONE' &&
            timezones.map((tz) => {
              const active = store.timezone === tz.value;
              return (
                <Pressable
                  key={tz.value}
                  accessibilityRole="button"
                  onPress={async () => {
                    setPicker(null);
                    if (!active) await save({ timezone: tz.value }, () => store.setTimezone(tz.value), 'Zona horaria guardada');
                  }}
                  style={rowStyle(active)}
                >
                  <Text style={{ flex: 1, color: theme.text, fontFamily: theme.font('600'), fontSize: 13.5 }}>{tz.label}</Text>
                  {active ? <Check size={16} color={theme.brand} /> : null}
                </Pressable>
              );
            })}
        </View>
      </PremiumBottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  pickRow: { flexDirection: 'row', alignItems: 'center', padding: 13, borderRadius: 15, borderWidth: 1 },
});
