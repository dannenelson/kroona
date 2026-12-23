// Ingången för en delad önskelista (brief 137, wireframes.md §11c):
// https://kroona.com/o/<token> med universal links (brief 140, iOS) och
// kroona://o/<token>. Utan appen visas webbsidan (brief 139). Skärmen anropar
// wishlist_join och svarar på varje status:
// - joined / already: ersätts av den delade listan (Samlingsdetalj). Vid
//   joined visas snackbaren "<lista> finns nu under Delat med mig · Visa".
//   Ligger samma lista redan direkt under (samma länk två gånger) går
//   skärmen bara tillbaka dit, så att listan inte ligger två gånger.
// - owner: ersätts av den egna önskelistan.
// - guest: listan i läsläge (GuestWishlist) med "Logga in för att reservera".
//   Länken sparas lokalt medan inloggningen pågår; efter inloggningen (även
//   en ihopslagning med ett befintligt konto) går man med och landar i listan.
// - invalid: "Länken fungerar inte längre", utan namn.
// - paused: det egna kontot är pausat (brief 149): "Ditt konto är pausat." och Kontakta oss.
// - fel i nätverket: "Det gick inte att öppna listan" och Försök igen.
// Öppnas länken när appen är stängd lägger roten Hem under (unstable_settings
// i app/_layout.tsx), så Tillbaka går till Hem.
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { makeStyles, typography, spacing } from '../../theme';
import TopBar from '../../components/TopBar';
import Button from '../../components/Button';
import { ScreenPlaceholder } from '../../components/LoadState';
import { useSnackbar } from '../../components/Snackbar';
import GuestWishlist from '../../components/wishlist/GuestWishlist';
import { clearPendingWishlist, savePendingWishlist } from '../../components/wishlist/PendingWishlistJoin';
import { REQUIRE_ACCOUNT_TEXT, useRequireAccount } from '../../components/auth/useRequireAccount';
import { currentUserId, useSession } from '../../lib/session';
import { queryClient } from '../../lib/db/hooks';
import {
  collectionSlug,
  fetchPublicWishlist,
  fetchSharedWithMe,
  joinWishlist,
  wishlistKeys,
  type PublicWishlist,
} from '../../lib/db/wishlists';
import { showSharedInSaved } from '../../lib/savedListKind';
import { MODERATION_TEXT, PAUSE_TEXT } from '../../lib/moderationErrors';
import { openContactMail } from '../../lib/contact';
import { useUserCollections } from '../../context/UserCollectionsContext';

export const ENTRY_TEXT = {
  invalidTitle: 'Länken fungerar inte längre',
  invalidHint: 'Be den som delade listan om en ny.',
  errorTitle: 'Det gick inte att öppna listan',
  retry: 'Försök igen',
  joined: 'finns nu under Delat med mig',
  show: 'Visa',
};


type State = { kind: 'loading' } | { kind: 'invalid' } | { kind: 'paused' } | { kind: 'error' } | { kind: 'guest'; list: PublicWishlist };

export default function SharedWishlistEntry() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const navigation = useNavigation();
  const styles = useStyles();
  const snackbar = useSnackbar();
  const { markSharedOpened } = useUserCollections();
  const requireAccount = useRequireAccount();
  const { ready } = useSession();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const open = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const { status, collectionId } = await joinWishlist(token);
      if (status === 'invalid') {
        setState({ kind: 'invalid' });
        return;
      }
      if (status === 'paused') {
        clearPendingWishlist();
        setState({ kind: 'paused' });
        return;
      }
      if (status === 'guest') {
        const list = await fetchPublicWishlist(token);
        setState(list ? { kind: 'guest', list } : { kind: 'invalid' });
        return;
      }
      const slug = collectionId ? await collectionSlug(collectionId) : null;
      if (!slug) {
        setState({ kind: 'invalid' });
        return;
      }
      clearPendingWishlist();
      if (status !== 'owner' && collectionId) {
        // Att gå med räknas som användning (Fortsätt där du var på Hem).
        markSharedOpened(collectionId);
      }
      if (status !== 'owner') {
        // Delat med mig ska ha listan innan den öppnas.
        // Kontot just nu: efter en inloggning kan det ha bytts (ihopslagning).
        const shared = await queryClient.fetchQuery({
          queryKey: wishlistKeys.shared(currentUserId()),
          queryFn: fetchSharedWithMe,
          staleTime: 0,
        });
        const name = shared.find((l) => l.slug === slug)?.name;
        if (status === 'joined' && name) {
          snackbar.show({
            icon: 'saved',
            subject: name,
            text: ENTRY_TEXT.joined,
            action: {
              label: ENTRY_TEXT.show,
              onPress: () => {
                showSharedInSaved();
                router.navigate('/saved');
              },
            },
          });
        }
      }
      // Samma lista direkt under: tillbaka dit i stället för en kopia ovanpå.
      const { routes, index } = navigation.getState() ?? { routes: [], index: 0 };
      const below = routes[index - 1];
      const belowId = (below?.params as { id?: string } | undefined)?.id;
      if (below?.name === 'collection/[id]' && belowId === slug) router.back();
      else router.replace({ pathname: '/collection/[id]', params: { id: slug } });
    } catch (e) {
      console.warn('Kunde inte öppna den delade listan', e instanceof Error ? e.message : e);
      setState({ kind: 'error' });
    }
  }, [token, router, navigation, snackbar, markSharedOpened]);

  // Sessionen behövs (gästen har också en); sedan en gång per länk.
  useEffect(() => {
    if (ready && token) void open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, token]);

  // Efter inloggningen (sessionen är då förnyad, även efter en ihopslagning)
  // går man med och landar i listan.
  const signIn = () => {
    savePendingWishlist(token);
    void requireAccount(REQUIRE_ACCOUNT_TEXT.wishlist, () => void open());
  };

  if (state.kind === 'guest') return <GuestWishlist list={state.list} onSignIn={signIn} onBack={back} />;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
      {state.kind === 'loading' ? (
        <ScreenPlaceholder />
      ) : (
        <View style={styles.message}>
          <Text style={styles.title} accessibilityRole="header">
            {state.kind === 'invalid'
              ? ENTRY_TEXT.invalidTitle
              : state.kind === 'paused'
                ? MODERATION_TEXT.accountPaused
                : ENTRY_TEXT.errorTitle}
          </Text>
          {state.kind === 'paused' ? (
            <Button variant="secondary" onPress={openContactMail}>
              {PAUSE_TEXT.contact}
            </Button>
          ) : null}
          {state.kind === 'invalid' ? <Text style={styles.hint}>{ENTRY_TEXT.invalidHint}</Text> : null}
          {state.kind === 'error' ? (
            <Button variant="secondary" onPress={() => void open()}>
              {ENTRY_TEXT.retry}
            </Button>
          ) : null}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  message: {
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxxl,
  },
  title: {
    ...typography.title2,
    color: t.colors.textPrimary,
    textAlign: 'center',
  },
  hint: {
    ...typography.body,
    color: t.colors.textSecondary,
    textAlign: 'center',
  },
}));
