// Mjuk fråga om inloggning i Sparat (brief 89; fas05-datamodell, Del 2,
// beslut 3): en stängbar rad överst för en gäst som har sparat en produkt
// eller skapat en egen lista. Tryck öppnar inloggningsarket. Stängs den visas
// den inte igen på enheten (AsyncStorage).
import { useEffect, useState } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { makeStyles, typography, spacing, radius, iconSize, useTheme } from '../../theme';
import Icon from '../Icon';
import Button from '../Button';
import { useSheet } from '../Sheet';
import { makeLoginStep } from './LoginStep';
import { useSession } from '../../lib/session';
import { onLocalReset } from '../../lib/localData';

const DISMISSED_KEY = '@kroona/loginPromptDismissed';

/** Texterna på raden; går att byta här. */
export const LOGIN_PROMPT_TEXT = {
  title: 'Behåll det du sparat',
  hint: 'Logga in så finns det kvar på alla dina enheter.',
  action: 'Logga in',
  close: 'Stäng',
};

/** Visas för en gäst som har något sparat, tills den stängs. */
export default function LoginPrompt({ hasContent, style }: { hasContent: boolean; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const sheet = useSheet();
  const { isAnonymous } = useSession();
  // null = inte läst än (visas inte förrän vi vet).
  const [dismissed, setDismissed] = useState<boolean | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(DISMISSED_KEY)
      .then((v) => setDismissed(v === '1'))
      .catch(() => setDismissed(false));
  }, []);
  // Ny gäst efter utloggning eller radering (brief 90): frågan kan visas igen.
  useEffect(() => onLocalReset(() => setDismissed(false)), []);

  if (!isAnonymous || !hasContent || dismissed !== false) return null;

  const dismiss = () => {
    setDismissed(true);
    AsyncStorage.setItem(DISMISSED_KEY, '1').catch((error) => console.warn('Kunde inte spara att frågan stängts', error));
  };

  return (
    <View style={[styles.card, style]}>
      <View style={styles.text}>
        <Text style={styles.title}>{LOGIN_PROMPT_TEXT.title}</Text>
        <Text style={styles.hint}>{LOGIN_PROMPT_TEXT.hint}</Text>
        <Button size="compact" variant="secondary" onPress={() => sheet.open(makeLoginStep())} style={styles.button}>
          {LOGIN_PROMPT_TEXT.action}
        </Button>
      </View>
      <Pressable onPress={dismiss} accessibilityRole="button" accessibilityLabel={LOGIN_PROMPT_TEXT.close} hitSlop={spacing.md}>
        <Icon name="close" color={colors.textSecondary} size={iconSize.sm} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginHorizontal: spacing.screenMargin,
    padding: spacing.lg,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    backgroundColor: t.colors.surface,
  },
  text: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    ...typography.headline,
    color: t.colors.textPrimary,
  },
  hint: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
  button: {
    alignSelf: 'flex-start',
    marginTop: spacing.md,
  },
}));
