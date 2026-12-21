// Inställningar › Utseende (brief 142): Ljust · Mörkt · System med en bock på
// den valda. Gäller direkt i hela appen och sparas lokalt (theme/ThemeProvider).
import { View } from 'react-native';
import { makeStyles, useTheme, spacing, type ThemePreference } from '../../theme';
import { GroupedRow, GroupedSection } from '../GroupedList';
import PanelPage from './PanelPage';

/** Texterna; går att byta här. Ordningen är sidans. */
export const APPEARANCE_TEXT = {
  title: 'Utseende',
  options: [
    { value: 'light', label: 'Ljust' },
    { value: 'dark', label: 'Mörkt' },
    { value: 'system', label: 'System' },
  ] as { value: ThemePreference; label: string }[],
};

export default function AppearancePage() {
  const styles = useStyles();
  const { preference, setPreference } = useTheme();

  return (
    <PanelPage title={APPEARANCE_TEXT.title}>
      <View style={styles.content}>
        <GroupedSection>
          {APPEARANCE_TEXT.options.map((o) => (
            <GroupedRow
              key={o.value}
              label={o.label}
              selected={preference === o.value}
              onPress={() => setPreference(o.value)}
            />
          ))}
        </GroupedSection>
      </View>
    </PanelPage>
  );
}

const useStyles = makeStyles(() => ({
  content: {
    paddingTop: spacing.lg,
  },
}));
