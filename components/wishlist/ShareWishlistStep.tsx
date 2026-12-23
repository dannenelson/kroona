// Dela önskelista (brief 137, wireframes.md §11a). Samma sheet för båda
// lägena:
// - Första gången (ingen länk, inga mottagare): förklaringen, Dela länk och
//   Kopiera länk.
// - Hantera delning (det finns en länk eller mottagare): "Delad med N" eller
//   "Ingen har öppnat länken än", mottagarna med ⋯ › Ta bort, Dela länk,
//   Kopiera länk, Skapa ny länk och Sluta dela.
// Ägaren ser aldrig något som beror på reservationer (§11a.4): sheeten läser
// bara delningsläget och mottagarlistan.
//
// Utvecklingsläget: innan universal links finns (brief 139) går appens egen
// adress att kopiera eller öppna härifrån, så att flödet kan provas.
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Alert, Platform, Pressable, Share, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { makeStyles, typography, spacing, motion, wishlist as wishlistTokens } from '../../theme';
import { SheetContent, SheetScrollView, useSheet, useSheetInsets, type SheetStep } from '../Sheet';
import { useSnackbar } from '../Snackbar';
import { usePausedSnackbar } from '../usePausedSnackbar';
import { isAccountPaused } from '../../lib/moderationErrors';
import { useAnchoredMenu } from '../AnchoredMenu';
import Button from '../Button';
import IconButton from '../IconButton';
import Avatar from '../Avatar';
import {
  fetchShareToken,
  isShared,
  removeMember,
  rotateShareToken,
  stopSharing,
  useRefreshSharing,
  useWishlistMembers,
  useWishlistSharing,
} from '../../lib/db/wishlists';
import { wishlistShareUrl } from '../../lib/wishlistLink';
import type { UserCollection } from '../../types/catalog';
import { useUserCollections } from '../../context/UserCollectionsContext';
import { useProductsBySlugs } from '../../lib/db/hooks';

/**
 * Appens egen adress till listan, bara för utvecklarlänkarna (bakom __DEV__).
 * I en byggd app kroona://o/<token>; i Expo Go exp://<dator>:<port>/--/o/<token>,
 * eftersom Expo Go inte tar emot kroona://. expo-linking ger rätt adress i båda.
 */
function wishlistAppUrl(token: string): string {
  return Linking.createURL(`o/${encodeURIComponent(token)}`);
}

/** Texterna (wireframes.md §11a); går att byta här. */
export const SHARE_TEXT = {
  title: 'Dela önskelista',
  intro:
    'Alla med länken kan se listan. De som har Kroona kan reservera det de tänker köpa. Du ser inte vad som reserveras, så överraskningen finns kvar.',
  missingSize: (n: number) => `${n} ${n === 1 ? 'produkt saknar' : 'produkter saknar'} storlek`,
  addSize: 'Lägg till',
  share: 'Dela länk',
  copy: 'Kopiera länk',
  copied: { text: 'Länken till', after: 'är kopierad' },
  sharedWith: (n: number) => `Delad med ${n}`,
  nobodyYet: 'Ingen har öppnat länken än',
  remove: 'Ta bort',
  removed: 'togs bort från',
  rotate: 'Skapa ny länk',
  rotateConfirm: 'Den gamla länken slutar fungera. De som redan har listan behåller den.',
  rotated: { text: 'Ny länk till', after: 'är skapad' },
  stop: 'Sluta dela',
  stopConfirm: 'Ingen kommer åt listan längre, och länken slutar fungera.',
  stopped: 'delas inte längre',
  cancel: 'Avbryt',
  error: 'Något gick fel. Kontrollera uppkopplingen och försök igen.',
  devCopy: 'Kopiera appens länk (utveckling)',
  devOpen: 'Öppna appens länk (utveckling)',
};

export function makeShareWishlistStep(collection: UserCollection): SheetStep {
  return {
    title: SHARE_TEXT.title,
    presentation: 'card',
    render: () => <ShareWishlist collection={collection} />,
  };
}

/** Systemets delning med listans webbadress. */
export async function shareWishlistUrl(token: string, name: string) {
  const url = wishlistShareUrl(token);
  // iOS visar länken som länk med `url`; Android tar bara `message`.
  await Share.share(Platform.OS === 'ios' ? { url, title: name } : { message: url, title: name });
}

function ShareWishlist({ collection }: { collection: UserCollection }) {
  const styles = useStyles();
  const sheet = useSheet();
  const router = useRouter();
  const snackbar = useSnackbar();
  const showPaused = usePausedSnackbar();
  const anchoredMenu = useAnchoredMenu();
  const slug = collection.id;
  const sharing = useWishlistSharing().get(slug);
  const shared = isShared(sharing);
  const members = useWishlistMembers(slug, shared);
  const refresh = useRefreshSharing();
  // Läget kan ha ändrats sedan sist (någon har öppnat länken).
  useEffect(() => {
    void refresh(slug);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const failed = (error: unknown) => {
    console.warn('Delning misslyckades', error instanceof Error ? error.message : error);
    // Pausat konto (brief 149): texten och Kontakta oss i stället för nätverksfelet.
    if (isAccountPaused(error)) showPaused();
    else snackbar.show({ icon: 'error', text: SHARE_TEXT.error });
  };

  const share = async () => {
    try {
      const token = await fetchShareToken(slug);
      void refresh(slug);
      await shareWishlistUrl(token, collection.name);
    } catch (e) {
      failed(e);
    }
  };

  const copy = async (url: (token: string) => string = wishlistShareUrl) => {
    try {
      const token = await fetchShareToken(slug);
      void refresh(slug);
      await Clipboard.setStringAsync(url(token));
      snackbar.show({ icon: 'share', text: SHARE_TEXT.copied.text, object: collection.name, after: SHARE_TEXT.copied.after });
    } catch (e) {
      failed(e);
    }
  };

  const openAppLink = async () => {
    try {
      const token = await fetchShareToken(slug);
      void refresh(slug);
      sheet.close();
      await Linking.openURL(wishlistAppUrl(token));
    } catch (e) {
      failed(e);
    }
  };

  const rotate = () =>
    Alert.alert(`${SHARE_TEXT.rotate}?`, SHARE_TEXT.rotateConfirm, [
      { text: SHARE_TEXT.cancel, style: 'cancel' },
      {
        text: SHARE_TEXT.rotate,
        onPress: async () => {
          try {
            await rotateShareToken(slug);
            await refresh(slug);
            snackbar.show({ icon: 'share', text: SHARE_TEXT.rotated.text, object: collection.name, after: SHARE_TEXT.rotated.after });
          } catch (e) {
            failed(e);
          }
        },
      },
    ]);

  const stop = () =>
    Alert.alert(`${SHARE_TEXT.stop}?`, SHARE_TEXT.stopConfirm, [
      { text: SHARE_TEXT.cancel, style: 'cancel' },
      {
        text: SHARE_TEXT.stop,
        style: 'destructive',
        onPress: async () => {
          try {
            await stopSharing(slug);
            await refresh(slug);
            sheet.close();
            snackbar.show({ icon: 'removed', subject: collection.name, text: SHARE_TEXT.stopped });
          } catch (e) {
            failed(e);
          }
        },
      },
    ]);

  const remove = async (userId: string, name: string) => {
    try {
      await removeMember(slug, userId);
      await refresh(slug);
      snackbar.show({ icon: 'removed', subject: name, text: SHARE_TEXT.removed, object: collection.name });
    } catch (e) {
      failed(e);
    }
  };

  // Produkter med flera storlekar men ingen vald (2026-12-21): en rad med
  // "Lägg till", som stänger sheeten (inget filter, ingen markering).
  const current = useUserCollections().getUserCollection(slug) ?? collection;
  const products = useProductsBySlugs(current.productIds).products;
  const missingSize = products.filter(
    (p) => !p.unavailable && (p.sizes?.length ?? 0) > 1 && !current.wishes?.[p.id]?.variantId,
  ).length;

  const list = members.data ?? [];
  const heading = list.length > 0 ? SHARE_TEXT.sharedWith(list.length) : SHARE_TEXT.nobodyYet;

  return (
    <SheetContent edgeToEdge>
      <ShareScroll>
        {shared ? (
          <View style={styles.section}>
            <Text style={styles.heading} accessibilityRole="header">
              {members.isLoading ? ' ' : heading}
            </Text>
            {list.map((m) => (
              <MemberRow
                key={m.userId}
                userId={m.userId}
                name={m.name}
                avatarUrl={m.avatarUrl}
                onOpen={
                  m.profileHandle
                    ? () => {
                        const id = m.profileHandle!;
                        sheet.close();
                        router.push({ pathname: '/profile/[id]', params: { id } });
                      }
                    : undefined
                }
                onRemove={(anchor) =>
                  anchoredMenu.open({
                    anchor,
                    items: [{ label: SHARE_TEXT.remove, icon: 'trash', onPress: () => void remove(m.userId, m.name) }],
                  })
                }
              />
            ))}
          </View>
        ) : (
          <Text style={styles.intro}>{SHARE_TEXT.intro}</Text>
        )}

        {missingSize > 0 ? (
          <Text style={styles.missing}>
            {`${SHARE_TEXT.missingSize(missingSize)} · `}
            <Text style={styles.missingLink} onPress={() => sheet.close()} accessibilityRole="link" suppressHighlighting={false}>
              {SHARE_TEXT.addSize}
            </Text>
          </Text>
        ) : null}

        <View style={styles.actions}>
          <Button onPress={share}>{SHARE_TEXT.share}</Button>
          <TextLink label={SHARE_TEXT.copy} onPress={() => void copy()} />
        </View>

        {shared ? (
          <View style={styles.actions}>
            <TextLink label={SHARE_TEXT.rotate} onPress={rotate} />
            <TextLink label={SHARE_TEXT.stop} onPress={stop} destructive />
          </View>
        ) : null}

        {__DEV__ ? (
          <View style={styles.actions}>
            <TextLink label={SHARE_TEXT.devCopy} onPress={() => void copy(wishlistAppUrl)} subtle />
            <TextLink label={SHARE_TEXT.devOpen} onPress={() => void openAppLink()} subtle />
          </View>
        ) : null}
      </ShareScroll>
    </SheetContent>
  );
}

/**
 * Listan i steget. Ett eget barn till SheetContent: marginalerna
 * (`useSheetInsets`) finns bara inuti SheetContent. Läst i samma komponent som
 * ritar SheetContent blev de 0, och innehållet började bakom rubriken.
 */
function ShareScroll({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const insets = useSheetInsets();
  return (
    <SheetScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.body, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.lg }]}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </SheetScrollView>
  );
}

type Anchor = { x: number; y: number; width: number; height: number };

function MemberRow({
  userId,
  name,
  avatarUrl,
  onOpen,
  onRemove,
}: {
  userId: string;
  name: string;
  avatarUrl: string | null;
  /** Publik profil: raden öppnar den. Annars går raden inte att trycka på (som ägarraden i heron). */
  onOpen?: () => void;
  onRemove: (anchor: Anchor) => void;
}) {
  const styles = useStyles();
  const moreRef = useRef<ComponentRef<typeof View>>(null);
  return (
    <View style={styles.member}>
      <Pressable
        disabled={!onOpen}
        onPress={onOpen}
        accessibilityRole={onOpen ? 'link' : 'text'}
        accessibilityLabel={onOpen ? `${name}, öppna profil` : name}
        style={({ pressed }) => [styles.memberMain, pressed && styles.pressed]}
      >
        <Avatar size={wishlistTokens.memberAvatar} personId={userId} imageUrl={avatarUrl} name={name} />
        <Text style={styles.memberName} numberOfLines={1}>
          {name}
        </Text>
      </Pressable>
      <View ref={moreRef} collapsable={false}>
        <IconButton
          name="more-horizontal"
          variant="bare"
          accessibilityLabel={`Fler val för ${name}`}
          onPress={() => moreRef.current?.measureInWindow((x, y, width, height) => onRemove({ x, y, width, height }))}
        />
      </View>
    </View>
  );
}

/** Textlänk i sheeten (som "Skicka ny kod" i inloggningen). */
export function TextLink({
  label,
  onPress,
  destructive = false,
  subtle = false,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  subtle?: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={spacing.sm} style={({ pressed }) => pressed && styles.pressed}>
      <Text style={[styles.link, destructive && styles.linkDanger, subtle && styles.linkSubtle]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: {
    flex: 1,
  },
  body: {
    gap: spacing.xl,
    paddingHorizontal: spacing.screenMargin,
  },
  missing: {
    ...typography.label,
    color: t.colors.textSecondary,
  },
  missingLink: {
    color: t.colors.textPrimary,
    textDecorationLine: 'underline',
  },
  intro: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
  section: {
    gap: spacing.sm,
  },
  heading: {
    ...typography.headline,
    color: t.colors.textPrimary,
  },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  memberMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  memberName: {
    ...typography.body,
    color: t.colors.textPrimary,
    flex: 1,
  },
  actions: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  link: {
    ...typography.label,
    color: t.colors.textPrimary,
  },
  linkDanger: {
    color: t.colors.danger,
  },
  linkSubtle: {
    color: t.colors.textTertiary,
  },
  pressed: {
    opacity: motion.pressedTextOpacity,
  },
}));
