import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Activity,
  ArrowLeftRight,
  Bell,
  Crown,
  FileSpreadsheet,
  HandCoins,
  Layers,
  PieChart,
  PiggyBank,
  Repeat,
  Settings,
  Tags,
  Inbox,
  Brain,
  Building2,
} from 'lucide-react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { CurvedHeroHeader } from '@/components/ui/CurvedHeroHeader';
import { PremiumCard } from '@/components/ui/PremiumCard';
import { useUser } from '@/hooks/useUser';
import { useSubscription } from '@/hooks/useSubscription';
import { alphaHex } from '@/lib/color-math';
import { triggerHaptic } from '@/lib/haptics';

interface HubModule {
  title: string;
  subtitle: string;
  href: string;
  color: string;
  Icon: typeof PieChart;
}

export default function ExploreScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { profile } = useUser();
  const { isTrial, isPremium, trialDaysRemaining, entitlements } = useSubscription();

  const planBadge = isTrial
    ? `Prueba · ${trialDaysRemaining}d restantes`
    : isPremium
      ? entitlements?.planName || 'Kolqi Premium'
      : 'Plan Básico';

  const sections: { title: string; items: HubModule[] }[] = [
    {
      title: 'Planificar',
      items: [
        { title: 'Presupuestos', subtitle: 'Topes del mes', href: '/budgets', color: theme.brand, Icon: PieChart },
        { title: 'Metas de ahorro', subtitle: 'Fondos y objetivos', href: '/savings-goals', color: theme.brand, Icon: PiggyBank },
        { title: 'Suscripciones', subtitle: 'Pagos que vienen', href: '/subscriptions', color: theme.coral, Icon: Repeat },
        { title: 'Préstamos', subtitle: 'Por cobrar y pagar', href: '/loans', color: theme.coral, Icon: HandCoins },
        { title: 'Planificación ZBB', subtitle: 'Avanzado: base cero', href: '/planning', color: theme.brand, Icon: Layers },
      ],
    },
    {
      title: 'Analizar',
      items: [
        { title: 'Análisis', subtitle: 'Salud y 50/30/20', href: '/analysis', color: theme.brand, Icon: Activity },
        { title: 'Reportes', subtitle: 'Excel, PDF y CSV', href: '/reports', color: theme.brand, Icon: FileSpreadsheet },
        { title: 'Divisas', subtitle: 'Tipos de cambio', href: '/exchange-rates', color: theme.coral, Icon: ArrowLeftRight },
      ],
    },
    {
      title: 'Automatizar',
      items: [
        { title: 'Por aprobar', subtitle: 'Gastos del correo', href: '/pending', color: theme.coral, Icon: Inbox },
        { title: 'Memoria', subtitle: 'Reglas y manos libres', href: '/memory', color: theme.brand, Icon: Brain },
      ],
    },
    {
      title: 'Configurar',
      items: [
        { title: 'Empresa', subtitle: 'Finanzas del negocio', href: '/business', color: theme.brand, Icon: Building2 },
        { title: 'Categorías y etiquetas', subtitle: 'Organiza tus rubros', href: '/settings/categories', color: theme.coral, Icon: Tags },
        { title: 'Notificaciones', subtitle: 'Alertas', href: '/notifications', color: theme.brand, Icon: Bell },
        { title: 'Planes y pagos', subtitle: 'Premium', href: '/billing', color: theme.coral, Icon: Crown },
        { title: 'Ajustes', subtitle: 'Tema, PIN, respaldo', href: '/settings', color: theme.brand, Icon: Settings },
      ],
    },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: theme.bg }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <CurvedHeroHeader>
          <View style={styles.profileRow}>
            {profile?.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: 20 }}>
                  {(profile?.full_name || 'L').slice(0, 1).toUpperCase()}
                </Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ color: '#FFFFFF', fontFamily: theme.font('800'), fontSize: theme.sp(19) }}>
                {profile?.full_name || 'Usuario Kolqi'}
              </Text>
              <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.75)', fontFamily: theme.font('500'), fontSize: theme.sp(12) }}>
                {profile?.email || ''}
              </Text>
            </View>
            <Pressable
              onPress={() => router.push('/settings' as any)}
              style={styles.gearBtn}
            >
              <Settings size={18} color="#FFFFFF" />
            </Pressable>
          </View>

          <Pressable
            onPress={() => router.push('/billing' as any)}
            style={styles.planBanner}
          >
            <Crown size={16} color="#FF9C73" />
            <Text style={{ flex: 1, color: '#FFFFFF', fontFamily: theme.font('700'), fontSize: theme.sp(12.5) }}>
              {planBadge}
            </Text>
            <Text style={{ color: '#FF9C73', fontFamily: theme.font('800'), fontSize: theme.sp(11.5) }}>
              Gestionar
            </Text>
          </Pressable>
        </CurvedHeroHeader>

        <View style={styles.body}>
          {sections.map((sec) => (
            <View key={sec.title} style={{ gap: 10 }}>
              <Text style={{ color: theme.textSecondary, fontFamily: theme.font('800'), fontSize: theme.sp(13), paddingLeft: 4 }}>
                {sec.title}
              </Text>
              <View style={styles.grid}>
                {sec.items.map((item) => {
                  const Icon = item.Icon;
                  return (
                    <Pressable
                      key={item.href}
                      onPress={() => {
                        triggerHaptic('selection');
                        router.push(item.href as any);
                      }}
                      style={({ pressed }) => [
                        styles.gridItem,
                        { opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
                      ]}
                    >
                      <PremiumCard padding={15} style={styles.tileCard}>
                        <View
                          style={[
                            styles.tileIcon,
                            {
                              backgroundColor: alphaHex(item.color, 0.14),
                              borderRadius: theme.iconRadius,
                            },
                          ]}
                        >
                          <Icon size={21} color={item.color} />
                        </View>
                        <Text numberOfLines={1} style={{ color: theme.text, fontFamily: theme.font('800'), fontSize: theme.sp(14), marginTop: 10 }}>
                          {item.title}
                        </Text>
                        <Text numberOfLines={1} style={{ color: theme.textMuted, fontFamily: theme.font('500'), fontSize: theme.sp(11.5), marginTop: 2 }}>
                          {item.subtitle}
                        </Text>
                      </PremiumCard>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingBottom: 16 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 50, height: 50, borderRadius: 25, borderWidth: 2, borderColor: 'rgba(255,255,255,0.4)' },
  avatarFallback: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gearBtn: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  planBanner: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  body: { padding: 16, gap: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridItem: { width: '48.3%' },
  tileCard: { minHeight: 112 },
  tileIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
});
