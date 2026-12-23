// Egen profilbild (brief 133): menyn Ta foto / Välj från bilder / Ta bort bild,
// från avataren på Profil och raden Profilbild i Inställningar. Bara riktiga
// konton; en gäst loggar in först och får sedan menyn. Den nya bilden visas
// direkt överallt där den egna avataren syns (profilens cache) medan den laddas
// upp, och den gamla kommer tillbaka om det inte gick.
// Brief 143: samma meny för omslagsbilden (useCoverMenu), beskuren till coverns
// format och tagen med bakre kameran.
import { ActionSheetIOS, Alert, Linking, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTheme } from '../../theme';
import { useSnackbar } from '../Snackbar';
import { REQUIRE_ACCOUNT_TEXT, useRequireAccount } from './useRequireAccount';
import { currentUserId } from '../../lib/session';
import { COVER_ASPECT, prepareAvatar, prepareCover, removeAvatar, removeCover, uploadAvatar, uploadCover } from '../../lib/avatarFile';
import { fetchOwnProfile, type OwnProfile } from '../../lib/db/profile';
import { userKeys } from '../../lib/db/userHooks';
import { queryKeys } from '../../lib/db/hooks';
import { isAccountPaused, isGuidelinesRequired } from '../../lib/moderationErrors';
import { isAccountPausedNow } from '../../lib/db/accountPause';
import { usePausedSnackbar } from '../usePausedSnackbar';
import { useGuidelinesPrompt } from './GuidelinesGate';

/** Texterna; går att byta här. */
export const AVATAR_TEXT = {
  title: 'Profilbild',
  change: 'Byt profilbild',
  camera: 'Ta foto',
  library: 'Välj från bilder',
  remove: 'Ta bort bild',
  cancel: 'Avbryt',
  saveFailed: 'Profilbilden kunde inte sparas',
  removeFailed: 'Profilbilden kunde inte tas bort',
  openFailed: 'Det gick inte att öppna bilden. Försök igen.',
  deniedTitle: 'Kroona får inte använda kameran',
  deniedMessage: 'Slå på kameran för Kroona i telefonens inställningar för att ta en profilbild.',
  openSettings: 'Öppna Inställningar',
};

/** Texterna för omslagsbilden (brief 143); går att byta här. */
export const COVER_TEXT = {
  title: 'Omslagsbild',
  none: 'Ingen',
  saveFailed: 'Omslagsbilden kunde inte sparas',
  removeFailed: 'Omslagsbilden kunde inte tas bort',
  deniedMessage: 'Slå på kameran för Kroona i telefonens inställningar för att ta en omslagsbild.',
};

type Kind = 'avatar' | 'cover';

/** Det som skiljer profilbilden och omslagsbilden åt. */
const KINDS = {
  avatar: {
    mutationKey: ['ownAvatar'],
    field: 'avatarUrl',
    aspect: [1, 1] as [number, number],
    camera: ImagePicker.CameraType.front,
    prepare: prepareAvatar,
    upload: uploadAvatar,
    remove: removeAvatar,
    title: AVATAR_TEXT.title,
    saveFailed: AVATAR_TEXT.saveFailed,
    removeFailed: AVATAR_TEXT.removeFailed,
    deniedMessage: AVATAR_TEXT.deniedMessage,
  },
  cover: {
    mutationKey: ['ownCover'],
    field: 'coverUrl',
    // Väljarens beskärning i coverns format (4:3, ur profileHero); prepareCover beskär ändå i mitten.
    aspect: [Math.round(COVER_ASPECT * 3), 3] as [number, number],
    camera: ImagePicker.CameraType.back,
    prepare: prepareCover,
    upload: uploadCover,
    remove: removeCover,
    title: COVER_TEXT.title,
    saveFailed: COVER_TEXT.saveFailed,
    removeFailed: COVER_TEXT.removeFailed,
    deniedMessage: COVER_TEXT.deniedMessage,
  },
} as const satisfies Record<Kind, { field: keyof OwnProfile } & Record<string, unknown>>;

type Change = { userId: string; uri: string | null };

export function useAvatarMenu() {
  return useProfileImageMenu('avatar');
}

/** Omslagsbilden (brief 143): samma meny som profilbilden. */
export function useCoverMenu() {
  return useProfileImageMenu('cover');
}

function useProfileImageMenu(kind: Kind) {
  const config = KINDS[kind];
  const { scheme } = useTheme();
  const snackbar = useSnackbar();
  const guidelines = useGuidelinesPrompt();
  const requireAccount = useRequireAccount();
  const queryClient = useQueryClient();
  const busy = useIsMutating({ mutationKey: config.mutationKey }) > 0;
  // Pausat konto (brief 149): texten och Kontakta oss.
  const showPaused = usePausedSnackbar();

  const show = (userId: string, url: string | null) =>
    queryClient.setQueryData<OwnProfile | null>(userKeys.profile(userId), (old) => (old ? { ...old, [config.field]: url } : old));

  const { mutate } = useMutation({
    mutationKey: config.mutationKey,
    // Utan nät: fel direkt i stället för att vänta på uppkoppling.
    networkMode: 'always',
    mutationFn: async ({ userId, uri }: Change) => {
      if (uri) return config.upload(userId, uri);
      await config.remove(userId);
      return null;
    },
    onMutate: async ({ userId, uri }: Change) => {
      const key = userKeys.profile(userId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<OwnProfile | null>(key)?.[config.field] ?? null;
      show(userId, uri);
      return { previous };
    },
    onSuccess: (url, { userId }) => {
      show(userId, url);
      void queryClient.invalidateQueries({ queryKey: userKeys.profile(userId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.people });
    },
    onError: (error, { userId, uri }, context) => {
      console.warn(config.title, error.message);
      show(userId, context?.previous ?? null);
      // Riktlinjerna (brief 145b): texten och knappen till arket i stället för felet.
      if (isGuidelinesRequired(error)) guidelines.show();
      else if (isAccountPaused(error)) showPaused();
      else snackbar.show({ icon: 'error', text: uri ? config.saveFailed : config.removeFailed });
    },
  });

  const pick = async (userId: string, source: 'camera' | 'library') => {
    try {
      if (source === 'camera' && !(await cameraAllowed(config.deniedMessage))) return;
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: config.aspect, quality: 1, exif: false };
      const result = await (source === 'camera'
        ? ImagePicker.launchCameraAsync({ ...options, cameraType: config.camera })
        : ImagePicker.launchImageLibraryAsync(options));
      const picked = result.canceled ? undefined : result.assets[0];
      if (picked) mutate({ userId, uri: await config.prepare(picked) });
    } catch (error) {
      console.warn(config.title, error instanceof Error ? error.message : error);
      snackbar.show({ icon: 'error', text: AVATAR_TEXT.openFailed });
    }
  };

  const openMenu = async () => {
    // Läses nu och inte vid renderingen: en gäst kan precis ha loggat in.
    const userId = currentUserId();
    if (!userId) return;
    // Pausat konto (brief 149): ingen bild laddas upp som databasen sedan nekar.
    if (await isAccountPausedNow(queryClient, userId)) {
      showPaused();
      return;
    }
    const profile = await queryClient
      .ensureQueryData({ queryKey: userKeys.profile(userId), queryFn: () => fetchOwnProfile(userId) })
      .catch(() => null);
    const items: { label: string; destructive?: boolean; onPress: () => void }[] = [
      { label: AVATAR_TEXT.camera, onPress: () => void pick(userId, 'camera') },
      { label: AVATAR_TEXT.library, onPress: () => void pick(userId, 'library') },
      ...(profile?.[config.field]
        ? [{ label: AVATAR_TEXT.remove, destructive: true, onPress: () => mutate({ userId, uri: null }) }]
        : []),
    ];
    if (Platform.OS === 'ios') {
      const destructive = items.findIndex((i) => i.destructive);
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [...items.map((i) => i.label), AVATAR_TEXT.cancel],
          cancelButtonIndex: items.length,
          destructiveButtonIndex: destructive < 0 ? undefined : destructive,
          userInterfaceStyle: scheme,
        },
        (index) => items[index]?.onPress(),
      );
    } else {
      // Android har högst tre knappar i dialogen; tryck utanför avbryter.
      Alert.alert(config.title, undefined, items.map((i) => ({ text: i.label, onPress: i.onPress })), { cancelable: true });
    }
  };

  return {
    /** Sant medan en bild sparas eller tas bort. */
    busy,
    open: () => {
      if (!busy) void requireAccount(REQUIRE_ACCOUNT_TEXT.avatar, () => void openMenu());
    },
  };
}

/**
 * Frågar om kameran först när den ska användas. Har man nekat tidigare visas
 * vägen till telefonens inställningar. Bildväljaren behöver ingen behörighet:
 * appen får bara den bild man väljer.
 */
async function cameraAllowed(deniedMessage: string): Promise<boolean> {
  const before = await ImagePicker.getCameraPermissionsAsync();
  if (before.granted) return true;
  if (before.canAskAgain) return (await ImagePicker.requestCameraPermissionsAsync()).granted;
  Alert.alert(AVATAR_TEXT.deniedTitle, deniedMessage, [
    { text: AVATAR_TEXT.cancel, style: 'cancel' },
    { text: AVATAR_TEXT.openSettings, onPress: () => void Linking.openSettings() },
  ]);
  return false;
}
