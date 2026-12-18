// Notiser (brief 64, 137): öppnas från klockan på Hem och glider in från höger.
// Riktiga notiser om delade önskelistor först (tabellen notifications), sedan
// dummylistan för gäster och i dev (NotificationsContext). Grupperade Idag /
// Tidigare, med tomläge. När skärmen öppnas markeras allt som läst och pricken
// på klockan försvinner. Tryck på en önskelistenotis öppnar listan, eller visar
// "Listan finns inte längre". Ingen push.
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme, typography, spacing, radius, iconSize, touchTarget, motion } from '../theme';
import { useNotifications } from '../context/NotificationsContext';
import type { AppNotification } from '../data/notifications';
import ScreenHeader from '../components/ScreenHeader';
import ScreenTop, { TOP_BAR_HEIGHT, useScrollTitle } from '../components/ScreenTop';
import Reanimated from 'react-native-reanimated';
import Icon from '../components/Icon';
import { useSnackbar } from '../components/Snackbar';
import { useSharedWishlists } from '../lib/db/wishlists';

const GROUPS: { key: AppNotification['group']; title: string }[] = [
  { key: 'today', title: 'Idag' },
  { key: 'earlier', title: 'Tidigare' },
];

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollTitle();
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const snackbar = useSnackbar();
  const { notifications, markAllRead, refresh } = useNotifications();
  const shared = useSharedWishlists();

  useEffect(() => refresh(), [refresh]);
  useEffect(() => markAllRead(), [markAllRead]);

  const openList = async (n: AppNotification) => {
    const lists = n.listDeleted ? [] : ((await shared.refetch()).data ?? shared.lists);
    const list = lists.find((l) => l.uuid === n.collectionId);
    if (list) router.push({ pathname: '/collection/[id]', params: { id: list.slug } });
    else snackbar.show({ icon: 'error', text: 'Listan finns inte längre' });
  };

  return (
    <View style={styles.container}>
      {/* Allt innehåll skrollar bakom toppen, även rubriken (brief 84, som Produktdetalj). */}
      <Reanimated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + TOP_BAR_HEIGHT, paddingBottom: insets.bottom + spacing.xxl }}
      >
        <ScreenHeader title="Notiser" />
        {notifications.length === 0 ? (
          <View style={styles.empty}>
            <Icon name="notification" color={colors.textTertiary} size={iconSize.lg * 2} />
            <Text style={styles.emptyTitle}>Inga notiser än</Text>
            <Text style={styles.emptyHint}>Här hamnar nyheter från det du följer och sparar.</Text>
          </View>
        ) : (
          GROUPS.map(({ key, title }) => {
            const items = notifications.filter((n) => n.group === key);
            if (items.length === 0) return null;
            return (
              <View key={key} style={styles.group}>
                <Text style={styles.groupTitle} accessibilityRole="header">
                  {title}
                </Text>
                {items.map((n) => (
                  <Pressable
                    key={n.id}
                    style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                    disabled={!n.collectionId}
                    onPress={() => void openList(n)}
                    accessible
                    accessibilityRole={n.collectionId ? 'button' : undefined}
                    accessibilityLabel={`${n.title}. ${n.text}. ${n.time}`}
                  >
                    <View style={styles.iconCircle}>
                      <Icon name={n.icon} color={colors.textPrimary} size={iconSize.md} />
                    </View>
                    <View style={styles.texts}>
                      <View style={styles.titleRow}>
                        <Text style={styles.title} numberOfLines={2}>
                          {n.title}
                        </Text>
                        <Text style={styles.time}>{n.time}</Text>
                      </View>
                      {n.text ? (
                        <Text style={styles.text} numberOfLines={2}>
                          {n.text}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            );
          })
        )}
      </Reanimated.ScrollView>
      <ScreenTop title={'Notiser'} scrollY={scrollY} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  group: {
    paddingTop: spacing.xl,
    gap: spacing.xs,
  },
  groupTitle: {
    ...typography.label,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
    paddingBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingHorizontal: spacing.screenMargin,
    paddingVertical: spacing.md,
  },
  pressed: {
    opacity: motion.pressedTextOpacity,
  },
  iconCircle: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.surfaceRaised,
  },
  texts: {
    flex: 1,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  title: {
    ...typography.body,
    color: t.colors.textPrimary,
    flex: 1,
  },
  time: {
    ...typography.caption,
    color: t.colors.textTertiary,
  },
  text: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxxl,
  },
  emptyTitle: {
    ...typography.title2,
    color: t.colors.textPrimary,
  },
  emptyHint: {
    ...typography.body,
    color: t.colors.textSecondary,
    textAlign: 'center',
  },
}));
