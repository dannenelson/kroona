// Följare (brief 144b, wireframes §9): under Integritet i profilpanelen. Lista
// med avatar, namn, @handle och Ta bort, med en fråga först. Borttagningen är
// tyst: den som tas bort får ingen notis.
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { makeStyles, spacing } from '../../theme';
import { useFollowers, useFollowerActions, type FollowPerson } from '../../lib/db/personFollows';
import { useSnackbar } from '../Snackbar';
import { LoadError } from '../LoadState';
import Pill from '../Pill';
import PanelPage from './PanelPage';
import FollowPersonRow, { FollowListEmpty } from './FollowPersonRow';

/** Texterna; går att byta här. */
export const FOLLOWERS_TEXT = {
  title: 'Följare',
  remove: 'Ta bort',
  cancel: 'Avbryt',
  confirmTitle: (who: string) => `Ta bort ${who} som följare?`,
  confirmMessage: (who: string) => `${who} får inte veta det.`,
  empty: 'Inga följare än',
  failed: 'Det gick inte. Kontrollera uppkopplingen och försök igen.',
};

export default function FollowersPage() {
  const styles = useStyles();
  const snackbar = useSnackbar();
  const { followers, loading, error, refetch } = useFollowers();
  const { remove } = useFollowerActions();
  const [removed, setRemoved] = useState<string[]>([]);
  const visible = followers.filter((f) => !removed.includes(f.userId));

  const confirmRemove = (person: FollowPerson) => {
    const who = person.handle ? `@${person.handle}` : person.name;
    Alert.alert(FOLLOWERS_TEXT.confirmTitle(who), FOLLOWERS_TEXT.confirmMessage(who), [
      { text: FOLLOWERS_TEXT.cancel, style: 'cancel' },
      {
        text: FOLLOWERS_TEXT.remove,
        style: 'destructive',
        onPress: async () => {
          setRemoved((r) => [...r, person.userId]);
          if ((await remove(person.userId)) !== 'ok') {
            setRemoved((r) => r.filter((id) => id !== person.userId));
            snackbar.show({ icon: 'error', text: FOLLOWERS_TEXT.failed });
          }
        },
      },
    ]);
  };

  return (
    <PanelPage title={FOLLOWERS_TEXT.title}>
      <View style={styles.content}>
        {error ? (
          <LoadError onRetry={() => void refetch()} />
        ) : loading ? null : visible.length === 0 ? (
          <FollowListEmpty text={FOLLOWERS_TEXT.empty} />
        ) : (
          visible.map((f) => (
            <FollowPersonRow
              key={f.userId}
              person={f}
              actions={
                <Pill size="filter" onPress={() => confirmRemove(f)}>
                  {FOLLOWERS_TEXT.remove}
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
