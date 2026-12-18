// Ingången för en delad önskelista (brief 137, wireframes.md §11c):
// kroona://o/<token> nu, https://kroona.com/o/<token> när universal links
// finns (brief 139). Skärmen ritar bara en laddningsvy; vart man hamnar
// avgörs av svaret från wishlist_join (del 4).
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { makeStyles } from '../../theme';
import TopBar from '../../components/TopBar';
import { ScreenPlaceholder } from '../../components/LoadState';

export default function SharedWishlistEntry() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const styles = useStyles();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <TopBar tone="plain" left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: back }} />
      <ScreenPlaceholder />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
}));
