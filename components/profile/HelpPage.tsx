// Hjälp i profilpanelen (brief 64, 135): platshållare tills det finns innehåll.
import { Text, View } from 'react-native';
import { makeStyles, useTheme, typography, spacing, iconSize } from '../../theme';
import Icon from '../Icon';
import PanelPage from './PanelPage';

export default function HelpPage() {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <PanelPage title="Hjälp">
      <View style={styles.empty}>
        <Icon name="clock" color={colors.textTertiary} size={iconSize.lg * 2} />
        <Text style={styles.emptyTitle}>Kommer snart</Text>
        <Text style={styles.emptyHint}>Den här delen finns inte i demot än.</Text>
      </View>
    </PanelPage>
  );
}

const useStyles = makeStyles((t) => ({
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.screenMargin,
    paddingTop: spacing.xxxl,
  },
  emptyTitle: {
    ...typography.title2,
    color: t.colors.textPrimary,
  },
  emptyHint: {
    ...typography.body,
    color: t.colors.textSecondary,
    textAlign: 'center',
  },
}));
