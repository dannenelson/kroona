// Flikarnas rubrikrad (brief 83): rubrik (`title1`) till vänster och valfri
// kontroll till höger (t.ex. "+" i Sparat, vyväljaren i Följer). Fast höjd 44
// (`tabHeader`), spacing.sm under safe area, innehållet centrerat, så att
// rubriken ligger på samma pixelrad på alla flikar och inget hoppar vid byte.
import type { ReactNode } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, typography, spacing, tabHeader } from '../theme';

export default function TabHeader({
  title,
  right,
  style,
}: {
  title: string;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.row, style]}>
      <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
      {right}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    marginTop: tabHeader.top,
    height: tabHeader.rowHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.screenMargin,
  },
  title: {
    ...typography.title1,
    color: t.colors.textPrimary,
    flexShrink: 1,
  },
}));
