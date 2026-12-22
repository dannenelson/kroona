// Hjälp i profilpanelen (brief 64, 135, 145): Kontakta oss (mejlappen) och
// Kroonas riktlinjer (appens webbläsare).
import { Linking, Text, View } from 'react-native';
import { makeStyles, useTheme, typography, spacing } from '../../theme';
import { GroupedRow, GroupedSection } from '../GroupedList';
import { openGuidelines } from '../../lib/guidelines';
import PanelPage from './PanelPage';

/** Texterna; går att byta här. */
export const HELP_TEXT = {
  title: 'Hjälp',
  intro: 'Har du frågor, eller vill du anmäla något? Mejla oss, så svarar vi så snart vi kan.',
  contact: 'Kontakta oss',
  email: 'info@kroona.com',
  guidelines: 'Riktlinjer',
};

export default function HelpPage() {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <PanelPage title={HELP_TEXT.title}>
      <View style={styles.content}>
        <Text style={styles.intro}>{HELP_TEXT.intro}</Text>
        <GroupedSection>
          <GroupedRow
            label={HELP_TEXT.contact}
            value={HELP_TEXT.email}
            onPress={() => void Linking.openURL(`mailto:${HELP_TEXT.email}`).catch(() => undefined)}
          />
          <GroupedRow label={HELP_TEXT.guidelines} onPress={() => openGuidelines(colors)} />
        </GroupedSection>
      </View>
    </PanelPage>
  );
}

const useStyles = makeStyles((t) => ({
  content: {
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  intro: {
    ...typography.body,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
  },
}));
