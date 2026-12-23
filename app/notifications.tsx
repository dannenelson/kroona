// Notiser (brief 64, 137): öppnas från klockan på Hem och glider in från höger.
// Riktiga notiser om delade önskelistor först (tabellen notifications), sedan
// dummylistan för gäster och i dev (NotificationsContext). Grupperade Idag /
// Tidigare, med tomläge. När skärmen öppnas markeras allt som läst och pricken
// på klockan försvinner. Tryck på en önskelistenotis öppnar listan, eller visar
// "Listan finns inte längre". Ingen push.
// Brief 144b: följnotiser (följer dig, vill följa dig, godkände din förfrågan)
// med personens avatar; tryck öppnar profilen. En följförfrågan har Godkänn
// och Neka direkt på raden.
import { useEffect, useState } from 'react';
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
import { useFollowerActions } from '../lib/db/personFollows';
import { usePausedSnackbar } from '../components/usePausedSnackbar';
import Avatar from '../components/Avatar';
import Pill from '../components/Pill';

/** Följförfrågan på raden (brief 144b). */
const REQUEST_TEXT = {
  approve: 'Godkänn',
  decline: 'Neka',
  approved: 'Godkänd',
  failed: 'Det gick inte. Kontrollera uppkopplingen och försök igen.',
};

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

  // Följförfrågningar som besvarats här: Godkänd visas på raden, Neka tar bort den.
  const { approve, decline } = useFollowerActions({ keepNotifications: true });
  const showPaused = usePausedSnackbar();
  const [answered, setAnswered] = useState<Record<string, 'approved' | 'declined'>>({});
  const answer = async (n: AppNotification, choice: 'approved' | 'declined') => {
    if (!n.person) return;
    setAnswered((a) => ({ ...a, [n.id]: choice }));
    const result = await (choice === 'approved' ? approve : decline)(n.person.userId);
    if (result !== 'ok') {
      setAnswered(({ [n.id]: _, ...rest }) => rest);
      if (result === 'paused') showPaused();
      else snackbar.show({ icon: 'error', text: REQUEST_TEXT.failed });
    }
  };
  const visible = notifications.filter((n) => answered[n.id] !== 'declined');
  const openPerson = (n: AppNotification) => {
    if (!n.person) return;
    router.push({ pathname: '/profile/[id]', params: { id: n.person.handle || n.person.userId } });
  };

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
        {visible.length === 0 ? (
          <View style={styles.empty}>
            <Icon name="notification" color={colors.textTertiary} size={iconSize.lg * 2} />
            <Text style={styles.emptyTitle}>Inga notiser än</Text>
            <Text style={styles.emptyHint}>Här hamnar nyheter från det du följer och sparar.</Text>
          </View>
        ) : (
          GROUPS.map(({ key, title }) => {
            const items = visible.filter((n) => n.group === key);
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
                    disabled={!n.collectionId && !n.person}
                    onPress={() => (n.person ? openPerson(n) : void openList(n))}
                    accessible={!n.followRequest}
                    accessibilityRole={n.collectionId || n.person ? 'button' : undefined}
                    accessibilityLabel={`${n.title}. ${n.text}. ${n.time}`}
                  >
                    {n.person ? (
                      <Avatar
                        size={touchTarget}
                        personId={n.person.userId}
                        name={n.person.name}
                        handle={n.person.handle}
                        imageUrl={n.person.avatarUrl ?? undefined}
                      />
                    ) : (
                      <View style={styles.iconCircle}>
                        <Icon name={n.icon} color={colors.textPrimary} size={iconSize.md} />
                      </View>
                    )}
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
                      {n.followRequest ? (
                        answered[n.id] === 'approved' ? (
                          <Text style={styles.answered}>{REQUEST_TEXT.approved}</Text>
                        ) : (
                          <View style={styles.requestButtons}>
                            <Pill size="filter" selected onPress={() => void answer(n, 'approved')}>
                              {REQUEST_TEXT.approve}
                            </Pill>
                            <Pill size="filter" onPress={() => void answer(n, 'declined')}>
                              {REQUEST_TEXT.decline}
                            </Pill>
                          </View>
                        )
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
  // Godkänn och Neka på en följförfrågan (brief 144b).
  requestButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  answered: {
    ...typography.label,
    color: t.colors.textSecondary,
    paddingTop: spacing.xs,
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
