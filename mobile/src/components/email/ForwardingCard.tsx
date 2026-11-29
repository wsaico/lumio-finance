import { Linking, Pressable, Share, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Forward, Share2 } from 'lucide-react-native';
import { Card } from '@/components/ui/kit';
import { apiGet } from '@/lib/api-client';
import { useAppTheme } from '@/theme/ThemeProvider';

interface ForwardInfo {
  address: string;
  gmailConfirmationCode: string | null;
  lastReceivedAt: string | null;
  receivedCount: number;
  gmailFilter: string;
}

/** Reenvío automático: los avisos del banco llegan a Kolqi sin dar permiso para leer el correo. Igual que en la web. */
export function ForwardingCard() {
  const theme = useAppTheme();
  const { data } = useQuery({
    queryKey: ['email-forward'],
    queryFn: () => apiGet<ForwardInfo>('/api/email-forward'),
    // Mientras espera el código de Gmail, revisa cada 15 segundos
    refetchInterval: (q) => (q.state.data && !q.state.data.gmailConfirmationCode && !q.state.data.receivedCount ? 15000 : false),
  });

  const strong = { color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(13.5) } as const;
  const muted = { color: theme.textMuted, fontFamily: theme.font('500'), fontSize: theme.sp(12) } as const;
  const link = { color: theme.brand, fontFamily: theme.font('800'), fontSize: theme.sp(12.5) } as const;
  const share = (value: string) => void Share.share({ message: value });

  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: theme.tints.blue, alignItems: 'center', justifyContent: 'center' }}>
          <Forward size={18} color={theme.brand} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={strong}>Reenvío automático de tus avisos</Text>
          <Text style={muted}>Sin dar permiso para leer tu correo. Llegan al instante.</Text>
        </View>
      </View>

      {!data ? (
        <Text style={muted}>Preparando tu dirección…</Text>
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Compartir o copiar tu dirección de Kolqi"
            onPress={() => share(data.address)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, backgroundColor: theme.muted, padding: 12 }}
          >
            <Text numberOfLines={1} style={[strong, { flex: 1 }]}>{data.address}</Text>
            <Share2 size={16} color={theme.brand} />
          </Pressable>

          <Text style={muted}>
            1. En Gmail: Configuración › Reenvío y correo POP/IMAP › Agregar una dirección de reenvío › pega tu dirección.
          </Text>
          {data.gmailConfirmationCode ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => share(data.gmailConfirmationCode!)}
              style={{ borderRadius: 16, backgroundColor: theme.tints.peach, padding: 12 }}
            >
              <Text style={muted}>2. Tu código de confirmación de Gmail:</Text>
              <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: 22, letterSpacing: 3 }}>
                {data.gmailConfirmationCode}
              </Text>
            </Pressable>
          ) : (
            <Text style={muted}>2. El código que manda Gmail aparecerá aquí solo.</Text>
          )}
          <Text style={muted}>3. Crea un filtro con tus bancos y elige “Reenviarlo a” tu dirección de Kolqi.</Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => Linking.openURL(`https://mail.google.com/mail/u/0/#search/${encodeURIComponent(data.gmailFilter)}`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <Text style={link}>Abrir la búsqueda de tus bancos en Gmail</Text>
            <ExternalLink size={14} color={theme.brand} />
          </Pressable>
          {data.receivedCount > 0 ? (
            <Text style={[muted, { color: theme.income }]}>Activo · {data.receivedCount} avisos recibidos</Text>
          ) : null}
        </>
      )}
    </Card>
  );
}
