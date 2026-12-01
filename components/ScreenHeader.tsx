import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { makeStyles, typography, spacing, homeHeader, screenHeader } from '../theme';

type Props = {
  title: string;
  /** Rader under rubriken (beskrivning, knappar, antal). */
  children?: ReactNode;
  /** Till höger om rubriken (brief 78, t.ex. "Fråga AI" i Kategorivy): mittlinjerad
   *  mot rubrikens första rad. Rubriken radbryter före den. */
  action?: ReactNode;
};

/**
 * Stor rubrik överst i innehållet på skärmar under flikarna (brief 54, 84):
 * `screenTitle` (Familjen Grotesk 28) som skrollar med innehållet. Tillbaka och
 * den lilla rubriken som tonar in ligger i ScreenTop (samma mönster som
 * Produktdetalj); innehållet börjar under toppbaren (`TOP_BAR_HEIGHT`).
 */
export default function ScreenHeader({ title, children, action }: Props) {
  const styles = useStyles();
  return (
    <View>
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
