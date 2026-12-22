// Kroonas riktlinjer vid start (brief 145): ett riktigt konto som inte har
// godkänt den aktuella versionen får arket en gång per start. Tills det är
// godkänt kan kontot inte publicera något (databasen säger nej); läsa och
// spara fungerar. Nya konton godkänner i inloggningsarket och ser aldrig det här.
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { makeStyles, typography, spacing, useTheme } from '../../theme';
import { SheetContent, useSheet, type SheetStep } from '../Sheet';
import Button from '../Button';
import { useOwnProfile } from '../../lib/db/profile';
import { acceptGuidelines } from '../../lib/db/moderation';
import { userKeys } from '../../lib/db/userHooks';
import { useSession } from '../../lib/session';
import { openGuidelines } from '../../lib/guidelines';
import { LOGIN_ERROR_TEXT } from '../../lib/auth';
import { useSnackbar } from '../Snackbar';
import { onUserDataError } from '../../lib/db/userData';
import { isGuidelinesRequired, MODERATION_TEXT } from '../../lib/moderationErrors';

/** Texterna i arket; går att byta här. */
export const GUIDELINES_TEXT = {
  title: 'Kroonas riktlinjer',
  body:
    'Kroona är en plats för inspiration. Var schysst, dela bara det du har rätt att dela, och utge dig inte för att vara någon annan. Godkänn riktlinjerna för att kunna göra din profil och dina samlingar publika.',
  accept: 'Godkänn',
  read: 'Läs riktlinjerna',
};

export default function GuidelinesGate() {
  const profile = useOwnProfile();
  const sheet = useSheet();
  const prompt = useGuidelinesPrompt();
  const shown = useRef(false);
  const needs = !!profile && !profile.guidelinesOk;
  useEffect(() => {
    if (!needs || shown.current) return;
    shown.current = true;
    sheet.open(guidelinesStep);
  }, [needs, sheet]);
  // Samlingar och önskelistor sparas optimistiskt (brief 145b): stoppas en
  // publik samling av riktlinjerna kommer felet hit, med knappen till arket.
  useEffect(() => onUserDataError((_text, error) => isGuidelinesRequired(error) && prompt.show()), [prompt]);
  return null;
}

const guidelinesStep: SheetStep = { title: GUIDELINES_TEXT.title, render: () => <GuidelinesStep /> };

/** Arket ovanpå ett annat ark (t.ex. Gör profilen publik): Godkänn går tillbaka i stället för att stänga. */
export const guidelinesFlowStep: SheetStep = { title: GUIDELINES_TEXT.title, render: () => <GuidelinesStep inFlow /> };

/**
 * När publicering stoppas för att riktlinjerna inte är godkända (brief 145b):
 * `open` visar arket, `show` visar texten i snackbaren med knappen Godkänn.
 */
export function useGuidelinesPrompt() {
  const sheet = useSheet();
  const snackbar = useSnackbar();
  return useMemo(() => {
    const open = () => sheet.open(guidelinesStep);
    return {
      open,
      show: () =>
        snackbar.show({ icon: 'error', text: MODERATION_TEXT.guidelines, action: { label: GUIDELINES_TEXT.accept, onPress: open } }),
    };
  }, [sheet, snackbar]);
}

function GuidelinesStep({ inFlow = false }: { inFlow?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const sheet = useSheet();
  const queryClient = useQueryClient();
  const { userId } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accept = async () => {
    setBusy(true);
    setError(null);
    const ok = await acceptGuidelines();
    setBusy(false);
    if (!ok) {
      setError(LOGIN_ERROR_TEXT.network);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: userKeys.profile(userId) });
    if (inFlow) sheet.pop();
    else sheet.close();
  };

  return (
    <SheetContent
      footer={
        <View style={footer.row}>
          <Button variant="secondary" onPress={() => openGuidelines(colors)}>
            {GUIDELINES_TEXT.read}
          </Button>
          <Button disabled={busy} onPress={accept}>
            {GUIDELINES_TEXT.accept}
          </Button>
        </View>
      }
    >
      <Text style={styles.body}>{GUIDELINES_TEXT.body}</Text>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </SheetContent>
  );
}

const footer = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
});

const useStyles = makeStyles((t) => ({
  body: {
    ...typography.body,
    color: t.colors.textSecondary,
  },
  error: {
    ...typography.label,
    color: t.colors.danger,
    marginTop: spacing.md,
  },
}));
