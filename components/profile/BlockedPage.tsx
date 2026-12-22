// Blockerade (brief 145, wireframes §9): under Integritet i profilpanelen.
// Lista med avatar, namn, @handle och Häv blockering, med en fråga först.
// Ingen följning eller mottagarskap kommer tillbaka av sig själv.
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { makeStyles, spacing } from '../../theme';
import { useBlocked, useBlockActions } from '../../lib/db/moderation';
import type { FollowPerson } from '../../lib/db/personFollows';
import { useSnackbar } from '../Snackbar';
import { LoadError } from '../LoadState';
import Pill from '../Pill';
import PanelPage from './PanelPage';
import FollowPersonRow, { FollowListEmpty } from './FollowPersonRow';
import { BLOCK_TEXT, whoLabel } from '../moderation/useModerationMenu';

/** Texterna; går att byta här (frågan och knappen i BLOCK_TEXT). */
export const BLOCKED_TEXT = {
  title: 'Blockerade',
  empty: 'Du har inte blockerat någon',
  failed: 'Det gick inte. Kontrollera uppkopplingen och försök igen.',
};

export default function BlockedPage() {
  const styles = useStyles();
  const snackbar = useSnackbar();
  const { blocked, loading, error, refetch } = useBlocked();
  const { unblock } = useBlockActions();
  const [removed, setRemoved] = useState<string[]>([]);
  const visible = blocked.filter((b) => !removed.includes(b.userId));

  const confirmUnblock = (person: FollowPerson) => {
    const who = whoLabel(person);
    Alert.alert(BLOCK_TEXT.unblockTitle(who), BLOCK_TEXT.unblockBody, [
      { text: BLOCK_TEXT.cancel, style: 'cancel' },
      {
        text: BLOCK_TEXT.unblock,
        onPress: async () => {
          setRemoved((r) => [...r, person.userId]);
          if (await unblock(person.userId)) {
            snackbar.show({ icon: 'blocked', text: BLOCK_TEXT.unblocked(who) });
          } else {
            setRemoved((r) => r.filter((id) => id !== person.userId));
            snackbar.show({ icon: 'error', text: BLOCKED_TEXT.failed });
          }
        },
      },
    ]);
  };

  return (
    <PanelPage title={BLOCKED_TEXT.title}>
      <View style={styles.content}>
        {error ? (
          <LoadError onRetry={() => void refetch()} />
        ) : loading ? null : visible.length === 0 ? (
          <FollowListEmpty text={BLOCKED_TEXT.empty} />
        ) : (
          visible.map((b) => (
            <FollowPersonRow
              key={b.userId}
              person={b}
              actions={
                <Pill size="filter" onPress={() => confirmUnblock(b)}>
                  {BLOCK_TEXT.unblock}
                </Pill>
              }
            />
          ))
        )}
      </View>
    </PanelPage>
  );
}

const useStyles = makeStyles(() => ({
  content: {
    paddingTop: spacing.lg,
  },
}));
