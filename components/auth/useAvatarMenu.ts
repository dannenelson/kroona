// Egen profilbild (brief 133): menyn Ta foto / Välj från bilder / Ta bort bild,
// från avataren på Profil och raden Profilbild i Inställningar. Bara riktiga
// konton; en gäst loggar in först och får sedan menyn. Den nya bilden visas
// direkt överallt där den egna avataren syns (profilens cache) medan den laddas
// upp, och den gamla kommer tillbaka om det inte gick.
import { ActionSheetIOS, Alert, Linking, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTheme } from '../../theme';
import { useSnackbar } from '../Snackbar';
import { REQUIRE_ACCOUNT_TEXT, useRequireAccount } from './useRequireAccount';
import { currentUserId } from '../../lib/session';
import { prepareAvatar, removeAvatar, uploadAvatar } from '../../lib/avatarFile';
import { fetchOwnProfile, type OwnProfile } from '../../lib/db/profile';
import { userKeys } from '../../lib/db/userHooks';
import { queryKeys } from '../../lib/db/hooks';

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

const MUTATION_KEY = ['ownAvatar'];

type Change = { userId: string; uri: string | null };

export function useAvatarMenu() {
  const { scheme } = useTheme();
  const snackbar = useSnackbar();
  const requireAccount = useRequireAccount();
  const queryClient = useQueryClient();
  const busy = useIsMutating({ mutationKey: MUTATION_KEY }) > 0;

  const show = (userId: string, avatarUrl: string | null) =>
    queryClient.setQueryData<OwnProfile | null>(userKeys.profile(userId), (old) => (old ? { ...old, avatarUrl } : old));

  const { mutate } = useMutation({
    mutationKey: MUTATION_KEY,
    // Utan nät: fel direkt i stället för att vänta på uppkoppling.
    networkMode: 'always',
    mutationFn: async ({ userId, uri }: Change) => {
      if (uri) return uploadAvatar(userId, uri);
      await removeAvatar(userId);
      return null;
    },
    onMutate: async ({ userId, uri }: Change) => {
      const key = userKeys.profile(userId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<OwnProfile | null>(key)?.avatarUrl ?? null;
      show(userId, uri);
      return { previous };
    },
    onSuccess: (url, { userId }) => {
      show(userId, url);
      void queryClient.invalidateQueries({ queryKey: userKeys.profile(userId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.people });
    },
    onError: (error, { userId, uri }, context) => {
      console.warn('Profilbilden', error.message);
      show(userId, context?.previous ?? null);
      snackbar.show({ icon: 'error', text: uri ? AVATAR_TEXT.saveFailed : AVATAR_TEXT.removeFailed });
    },
  });

  const pick = async (userId: string, source: 'camera' | 'library') => {
    try {
      if (source === 'camera' && !(await cameraAllowed())) return;
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1, exif: false };
      const result = await (source === 'camera'
        ? ImagePicker.launchCameraAsync({ ...options, cameraType: ImagePicker.CameraType.front })
        : ImagePicker.launchImageLibraryAsync(options));
      const picked = result.canceled ? undefined : result.assets[0];
      if (picked) mutate({ userId, uri: await prepareAvatar(picked) });
    } catch (error) {
      console.warn('Profilbilden', error instanceof Error ? error.message : error);
      snackbar.show({ icon: 'error', text: AVATAR_TEXT.openFailed });
    }
  };

  const openMenu = async () => {
    // Läses nu och inte vid renderingen: en gäst kan precis ha loggat in.
    const userId = currentUserId();
    if (!userId) return;
    const profile = await queryClient
      .ensureQueryData({ queryKey: userKeys.profile(userId), queryFn: () => fetchOwnProfile(userId) })
      .catch(() => null);
    const items: { label: string; destructive?: boolean; onPress: () => void }[] = [
      { label: AVATAR_TEXT.camera, onPress: () => void pick(userId, 'camera') },
      { label: AVATAR_TEXT.library, onPress: () => void pick(userId, 'library') },
      ...(profile?.avatarUrl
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
      Alert.alert(AVATAR_TEXT.title, undefined, items.map((i) => ({ text: i.label, onPress: i.onPress })), { cancelable: true });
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
async function cameraAllowed(): Promise<boolean> {
  const before = await ImagePicker.getCameraPermissionsAsync();
  if (before.granted) return true;
  if (before.canAskAgain) return (await ImagePicker.requestCameraPermissionsAsync()).granted;
  Alert.alert(AVATAR_TEXT.deniedTitle, AVATAR_TEXT.deniedMessage, [
    { text: AVATAR_TEXT.cancel, style: 'cancel' },
    { text: AVATAR_TEXT.openSettings, onPress: () => void Linking.openSettings() },
  ]);
  return false;
}
