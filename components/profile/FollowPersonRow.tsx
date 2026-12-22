// En person i Integritets listor (brief 144b): Följförfrågningar och Följare.
// Avatar, namn och @handle; knappar till höger. Tryck på personen stänger
// panelen och öppnar profilen.
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { makeStyles, typography, spacing, listRow, motion } from '../../theme';
import Avatar from '../Avatar';
import type { FollowPerson } from '../../lib/db/personFollows';
import { usePanel } from './panelContext';

export default function FollowPersonRow({ person, actions }: { person: FollowPerson; actions: ReactNode }) {
  const styles = useStyles();
  const router = useRouter();
  const panel = usePanel();
  const open = () =>
    panel.leave(() => router.push({ pathname: '/profile/[id]', params: { id: person.handle || person.userId } }));
  return (
    <View style={styles.row}>
      <Pressable
        style={({ pressed }) => [styles.person, pressed && styles.pressed]}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={person.handle ? `${person.name}, @${person.handle}` : person.name}
      >
        <Avatar
          size={listRow.compactThumb}
          personId={person.userId}
          name={person.name}
          handle={person.handle}
          imageUrl={person.avatarUrl}
        />
        <View style={styles.texts}>
          <Text style={styles.name} numberOfLines={1}>
            {person.name || (person.handle ? `@${person.handle}` : '')}
          </Text>
          {person.handle ? (
            <Text style={styles.handle} numberOfLines={1}>
              @{person.handle}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <View style={styles.actions}>{actions}</View>
    </View>
  );
}

/** Tomläget i listorna. */
export function FollowListEmpty({ text }: { text: string }) {
  const styles = useStyles();
  return <Text style={styles.empty}>{text}</Text>;
}

const useStyles = makeStyles((t) => ({
  row: {
    minHeight: listRow.compactHeight,
    paddingHorizontal: spacing.screenMargin,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  person: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  pressed: {
    opacity: motion.pressedTextOpacity,
  },
  texts: {
    flex: 1,
  },
  name: {
    ...typography.headline,
    color: t.colors.textPrimary,
  },
  handle: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  empty: {
    ...typography.body,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
  },
}));
