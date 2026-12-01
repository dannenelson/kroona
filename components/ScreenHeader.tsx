import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { makeStyles, typography, spacing, homeHeader, screenHeader } from '../theme';
import TopBar from './TopBar';

type Props = {
  title: string;
  /** Rader under rubriken (beskrivning, knappar, antal). */
  children?: ReactNode;
  /** Till höger om rubriken (brief 78, t.ex. "Fråga AI" i Kategorivy): mittlinjerad
   *  mot rubrikens första rad. Rubriken radbryter före den. */
  action?: ReactNode;
};

/**
 * Topp för list- och filtervyer utan bild (brief 54: Kategorivy, Alla
 * kategorier, Alla områden, Områdesdetalj, Idéer): tillbakaknapp i TopBar och
 * rubrik i `screenTitle` (Familjen Grotesk 28). Safe area hanteras av skärmen.
 */
export default function ScreenHeader({ title, children, action }: Props) {
  const router = useRouter();
  const styles = useStyles();
  return (
    <View>
      <TopBar left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: () => router.back() }} />
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {action ? <View style={styles.action}>{action}</View> : null}
        </View>
        {children}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: {
    paddingHorizontal: spacing.screenMargin,
    paddingTop: screenHeader.titleTop,
    gap: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  title: {
    ...typography.screenTitle,
    color: t.colors.textPrimary,
    flex: 1,
  },
  // Pillen (36) mittlinjerad mot rubrikens första rad (32).
  action: {
    marginTop: (typography.screenTitle.lineHeight - homeHeader.filterPillHeight) / 2,
  },
}));
