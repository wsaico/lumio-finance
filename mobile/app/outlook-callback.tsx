import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useAppTheme } from '@/theme/ThemeProvider';
import { showAppToast } from '@/stores/toast-store';

// En la versión web, cierra la ventana de autorización y devuelve el resultado
WebBrowser.maybeCompleteAuthSession();

/** Vuelta desde Microsoft al conectar Outlook / Hotmail. */
export default function OutlookCallbackScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ status?: string; error?: string }>();

  useEffect(() => {
    const status = Array.isArray(params.status) ? params.status[0] : params.status;
    const err = Array.isArray(params.error) ? params.error[0] : params.error;
    if (status === 'connected') {
      showAppToast.success({ title: 'Outlook conectado', description: 'Ya puedes revisar tu correo.' });
    } else if (status === 'error' || err) {
      showAppToast.error({ title: 'No se pudo conectar Outlook', description: err || 'Inténtalo de nuevo.' });
    }
    const timer = setTimeout(() => router.replace('/pending' as any), 250);
    return () => clearTimeout(timer);
  }, [params.status, params.error, router]);

  return (
    <View style={[styles.center, { backgroundColor: theme.bg }]}>
      <ActivityIndicator size="large" color={theme.brand} />
      <Text style={{ color: theme.textSecondary, fontFamily: theme.font('600'), fontSize: 13.5, marginTop: 12 }}>
        Conectando Outlook...
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
