import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useNotifications } from '../context/NotificationsContext';
import { makeStyles, typography, spacing, touchTarget, homeHeader, tabBar, tabHeader } from '../theme';
import { useProfileDisplay } from '../lib/db/profile';
import { sessionGreetingFor } from '../lib/greetings';
import Avatar from './Avatar';
import KroonaLogo from './KroonaLogo';
import NotificationIcon from './NotificationIcon';


/**
 * Hem-toppen (brief 46): toppraden 44 med avatar (brief 90: personikon för en
 * gäst; för ett riktigt konto personavataren från brief 123, samma källa som Profil), Kroona-logotypen
 * absolut centrerad (oberoende av sidoelementens bredd) och notisikonen i en
 * 44 × 44 träffyta, sedan hälsningen efter tid på dygnet.
 */
export default function Header() {
  const styles = useStyles();
  const router = useRouter();
  const { hasUnread } = useNotifications();
  const { guest, name, firstName, avatar } = useProfileDisplay();
  return (
    <View style={styles.wrapper}>
      <View style={styles.row}>
        {/* Logotypen ligger i ett eget lager över hela raden, så den står mitt på. */}
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <KroonaLogo height={homeHeader.logoHeight} />
        </View>
        {/* Avatar 44 (brief 83, tidigare 40), träffyta 44. Öppnar Profil, som glider
            in från vänster (brief 64). */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={name ? `Profil, ${name}` : 'Profil'}
          hitSlop={(touchTarget - homeHeader.avatar) / 2}
          onPress={() => router.push('/me')}
        >
          <Avatar {...avatar} anonymous={guest} size={homeHeader.avatar} initialStyle={styles.initials} />
        </Pressable>
        {/* Notiser (brief 64), glider in från höger. Prick när det finns olästa. */}
        <Pressable
          style={styles.bell}
          accessibilityRole="button"
          accessibilityLabel={hasUnread ? 'Notiser, olästa' : 'Notiser'}
          onPress={() => router.push('/notifications')}
        >
          <NotificationIcon size={tabBar.iconSize} unread={hasUnread} />
        </Pressable>
      </View>
      {/* Varierande hälsning (lib/greetings.ts), samma hela sessionen, med förnamnet
          för ett riktigt konto och utan namn för en gäst (brief 90). Alla rader ryms
          på en rad i full storlek; ett oväntat långt namn bryts, högst två rader. */}
      <Text style={styles.greeting} numberOfLines={2}>
        {sessionGreetingFor(firstName)}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // Toppraden på samma höjd som flikarnas rubrikrad (brief 83).
  wrapper: {
    paddingTop: tabHeader.top,
    paddingHorizontal: spacing.screenMargin,
    gap: spacing.xl, // toppraden → hälsning 24 (brief 49)
  },
  row: {
    height: homeHeader.rowHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bell: {
    width: touchTarget,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    // Ikonens kant (inte träffytans) linjerar med skärmmarginalen.
    marginRight: -(touchTarget - tabBar.iconSize) / 2,
  },
  // Initialerna skalas upp med avataren (body 15 vid 32 → headline 17 vid 40).
  initials: {
    ...typography.headline,
  },
  greeting: {
    ...typography.greeting,
    color: t.colors.textPrimary,
  },
}));
