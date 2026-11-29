import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Check, Mail, X } from 'lucide-react-native';
import { Card, PillButton, ScreenHeader } from '@/components/ui/kit';
import { useEmailPending, type PendingEmail } from '@/hooks/useEmailPending';
import { useAppTheme } from '@/theme/ThemeProvider';
import { ForwardingCard } from '@/components/email/ForwardingCard';

const KIND = { EXPENSE: 'Gasto', INCOME: 'Ingreso', CARD_PAYMENT: 'Pago de tarjeta' };

export default function PendingScreen() {
  const theme = useAppTheme();
  const { data, isLoading, isError, refetch, isRefetching, scan, decide, connectOutlook, disconnectOutlook } =
    useEmailPending();
  const items: PendingEmail[] = data?.pending || [];
  const muted = { color: theme.textMuted, fontFamily: theme.font('600'), fontSize: 12.5 } as const;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScreenHeader title="Gastos por aprobar" />
      <ScrollView
        contentContainerStyle={{ padding: 14, gap: 12 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      >
        <PillButton
          label="Revisar mi correo"
          variant="soft"
          loading={scan.isPending}
          icon={<Mail size={16} color={theme.brand} />}
          onPress={() => scan.mutate()}
        />
        {data ? (
          <Card style={{ gap: 10 }}>
            <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: 14 }}>Tus correos</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Mail size={16} color={data.gmailConnected ? theme.income : theme.textMuted} />
              <Text style={[muted, { flex: 1 }]}>
                {data.gmailConnected ? 'Gmail conectado' : 'Gmail: se conecta desde la versión web'}
              </Text>
            </View>
            {data.outlookConfigured ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Mail size={16} color={data.outlookConnected ? theme.income : theme.textMuted} />
                <Text numberOfLines={1} style={[muted, { flex: 1 }]}>
                  {data.outlookConnected
                    ? `Outlook conectado${data.outlookEmail ? ` · ${data.outlookEmail}` : ''}`
                    : 'Outlook o Hotmail sin conectar'}
                </Text>
                <PillButton
                  label={data.outlookConnected ? 'Quitar' : 'Conectar'}
                  variant={data.outlookConnected ? 'outline' : 'soft'}
                  loading={connectOutlook.isPending || disconnectOutlook.isPending}
                  onPress={() => (data.outlookConnected ? disconnectOutlook.mutate() : connectOutlook.mutate())}
                />
              </View>
            ) : null}
          </Card>
        ) : null}

        <ForwardingCard />

        {isLoading ? <ActivityIndicator color={theme.brand} /> : null}
        {isError ? <Text style={muted}>No se pudieron cargar los pendientes. Desliza para reintentar.</Text> : null}
        {data && items.length === 0 ? (
          <Card style={{ alignItems: 'center' }}>
            <Text style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: 15 }}>Nada pendiente 🎉</Text>
          </Card>
        ) : null}

        {items.length > 1 ? (
          <PillButton
            label={`Aprobar los ${items.length}`}
            loading={decide.isPending}
            icon={<Check size={16} color="#FFFFFF" />}
            onPress={() => decide.mutate({ action: 'bulk_import', items })}
          />
        ) : null}

        {items.map((item) => (
          <Card key={item.externalEmailId}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: 15 }}>
                  {item.vendor}
                </Text>
                <Text numberOfLines={1} style={muted}>
                  {KIND[item.transactionType]} · {item.sourceLabel} · {item.suggestedCategoryName}
                </Text>
                <Text style={muted}>
                  {new Date(item.transactionDate).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })}
                </Text>
              </View>
              <Text
                style={{
                  color: item.transactionType === 'INCOME' ? theme.income : theme.text,
                  fontFamily: theme.font('800'),
                  fontSize: 17,
                }}
              >
                {item.currencyCode === 'PEN' ? 'S/' : 'US$'} {item.amount.toFixed(2)}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PillButton
                label="Aprobar"
                style={{ flex: 1 }}
                disabled={decide.isPending}
                icon={<Check size={16} color="#FFFFFF" />}
                onPress={() => decide.mutate({ action: 'bulk_import', items: [item] })}
              />
              <PillButton
                label="Descartar"
                variant="outline"
                disabled={decide.isPending}
                icon={<X size={16} color={theme.text} />}
                onPress={() => decide.mutate({ action: 'reject', items: [item] })}
              />
            </View>
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}
