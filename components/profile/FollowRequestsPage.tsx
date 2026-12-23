// Följförfrågningar (brief 144b, wireframes §9): under Integritet i
// profilpanelen. Lista med avatar, namn, @handle och Godkänn/Neka. Ett svar
// tar bort raden direkt och läggs tillbaka om det inte gick.
import { useState } from 'react';
import { View } from 'react-native';
import { makeStyles, spacing } from '../../theme';
import { useFollowRequests, useFollowerActions, type FollowerActionResult } from '../../lib/db/personFollows';
import { usePausedSnackbar } from '../usePausedSnackbar';
import { useSnackbar } from '../Snackbar';
import { LoadError } from '../LoadState';
import Pill from '../Pill';
import PanelPage from './PanelPage';
import FollowPersonRow, { FollowListEmpty } from './FollowPersonRow';

/** Texterna; går att byta här. */
export const FOLLOW_REQUESTS_TEXT = {
  title: 'Följförfrågningar',
  approve: 'Godkänn',
  decline: 'Neka',
  empty: 'Inga förfrågningar',
  failed: 'Det gick inte. Kontrollera uppkopplingen och försök igen.',
};

export default function FollowRequestsPage() {
  const styles = useStyles();
  const snackbar = useSnackbar();
  const { requests, loading, error, refetch } = useFollowRequests();
  const { approve, decline } = useFollowerActions();
  const showPaused = usePausedSnackbar();
  const [answered, setAnswered] = useState<string[]>([]);
  const visible = requests.filter((r) => !answered.includes(r.userId));

  const answer = async (userId: string, action: (id: string) => Promise<FollowerActionResult>) => {
    setAnswered((a) => [...a, userId]);
    const result = await action(userId);
    if (result !== 'ok') {
      setAnswered((a) => a.filter((id) => id !== userId));
      if (result === 'paused') showPaused();
      else snackbar.show({ icon: 'error', text: FOLLOW_REQUESTS_TEXT.failed });
    }
  };

  return (
    <PanelPage title={FOLLOW_REQUESTS_TEXT.title}>
      <View style={styles.content}>
        {error ? (
          <LoadError onRetry={() => void refetch()} />
        ) : loading ? null : visible.length === 0 ? (
          <FollowListEmpty text={FOLLOW_REQUESTS_TEXT.empty} />
        ) : (
          visible.map((r) => (
            <FollowPersonRow
              key={r.userId}
              person={r}
              actions={
                <>
                  <Pill size="filter" selected onPress={() => void answer(r.userId, approve)}>
                    {FOLLOW_REQUESTS_TEXT.approve}
                  </Pill>
                  <Pill size="filter" onPress={() => void answer(r.userId, decline)}>
                    {FOLLOW_REQUESTS_TEXT.decline}
                  </Pill>
                </>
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
