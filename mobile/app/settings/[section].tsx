import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useAppTheme } from '@/theme/ThemeProvider';
import { TopAppHeader } from '@/components/navigation/TopAppHeader';
import { GeneralSection } from '@/components/settings/GeneralSection';
import { AppearanceSection } from '@/components/settings/AppearanceSection';
import { TransactionsSection } from '@/components/settings/TransactionsSection';
import { LocalizationSection } from '@/components/settings/LocalizationSection';
import { DataSection } from '@/components/settings/DataSection';
import { AboutSection } from '@/components/settings/AboutSection';
import { SECTIONS } from '@/lib/settings-catalog';

// Mismo nombre que en el menú de Ajustes y en la web (catálogo compartido)
const META: Record<string, { title: string; subtitle: string }> = Object.fromEntries(
  Object.entries(SECTIONS).map(([id, s]) => [id, { title: s.title, subtitle: s.description }])
);

export default function SettingsSectionScreen() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const theme = useAppTheme();
  const key = String(section || 'general');
  const meta = META[key] || META.general;

  return (
    <View style={[styles.screen, { backgroundColor: theme.bg }]}>
      <TopAppHeader title={meta.title} subtitle={meta.subtitle} showBack />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
        style={styles.screen}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
        >
          {key === 'general' && <GeneralSection />}
          {key === 'appearance' && <AppearanceSection />}
          {key === 'transactions' && <TransactionsSection />}
          {key === 'localization' && <LocalizationSection />}
          {key === 'data' && <DataSection />}
          {key === 'about' && <AboutSection />}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 46 },
});
