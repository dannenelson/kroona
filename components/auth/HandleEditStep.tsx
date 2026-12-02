// Användarnamn i Inställningar → Konto (brief 91). Kontrollen sker medan man
// skriver: efter en kort paus frågar databasen (handle_available) om det är
// ledigt, och tecken och längd kontrolleras direkt. Den unika regeln i
// databasen är sista spärren. Ett handle som användaren själv valt fylls
// aldrig om automatiskt.
import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { makeStyles, typography, fonts, spacing } from '../../theme';
import { SheetContent, useSheet, type SheetStep } from '../Sheet';
import { useSnackbar } from '../Snackbar';
import Button from '../Button';
import { useFieldStyles } from '../fieldStyles';
import { checkHandle, useProfileActions, type HandleCheck } from '../../lib/db/profile';
import { LOGIN_ERROR_TEXT } from '../../lib/auth';

/** Texterna i arket; går att byta här. */
export const HANDLE_TEXT = {
  title: 'Användarnamn',
  label: 'Användarnamn',
  save: 'Spara',
  ok: 'Ledigt',
  taken: 'Användarnamnet är upptaget.',
  invalid: 'Använd bara a–z och 0–9.',
  length: 'Använd 2–30 tecken.',
  saved: (handle: string) => `Ditt användarnamn är nu @${handle}`,
};

/** Paus innan databasen tillfrågas (ms). */
const CHECK_DELAY = 400;

export function makeHandleEditStep(current: string): SheetStep {
  return { title: HANDLE_TEXT.title, render: () => <HandleEditStep current={current} /> };
}

function HandleEditStep({ current }: { current: string }) {
  const styles = useStyles();
  const fieldStyles = useFieldStyles();
  const sheet = useSheet();
  const snackbar = useSnackbar();
  const { updateHandle } = useProfileActions();
  const [handle, setHandle] = useState(current);
  const [status, setStatus] = useState<HandleCheck | 'checking' | 'same' | null>('same');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);

  // Kontrollen medan man skriver: tecken och längd direkt, ledigt efter en paus.
  useEffect(() => {
    setError(null);
    if (handle === current) {
      setStatus('same');
      return;
    }
    if (!/^[a-z0-9]*$/.test(handle)) {
      setStatus('invalid');
      return;
    }
    if (handle.length < 2 || handle.length > 30) {
      setStatus('length');
      return;
    }
    setStatus('checking');
    let cancelled = false;
    const t = setTimeout(async () => {
      const result = await checkHandle(handle);
      if (!cancelled) setStatus(result);
    }, CHECK_DELAY);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [handle, current]);

  const save = async () => {
    if (status !== 'ok') return;
    setBusy(true);
    const result = await updateHandle(handle);
    setBusy(false);
    if (result === 'ok') {
      sheet.close();
      snackbar.show({ icon: 'edited', text: HANDLE_TEXT.saved(handle) });
    } else if (result === 'taken') setStatus('taken');
    else if (result === 'invalid') setStatus('invalid');
    else setError(LOGIN_ERROR_TEXT.network);
  };

  const message =
    error ??
    (status === 'ok'
      ? HANDLE_TEXT.ok
      : status === 'taken'
        ? HANDLE_TEXT.taken
        : status === 'invalid'
          ? HANDLE_TEXT.invalid
          : status === 'length'
            ? HANDLE_TEXT.length
            : null);

  return (
    <SheetContent
      footer={
        <Button disabled={status !== 'ok' || busy} onPress={save}>
          {HANDLE_TEXT.save}
        </Button>
      }
    >
      <Text style={fieldStyles.label} nativeID="handle-edit-label">
        {HANDLE_TEXT.label}
      </Text>
      <View style={[fieldStyles.input, styles.field, focused && fieldStyles.inputFocused]}>
        <Text style={styles.at}>@</Text>
        <TextInput
          value={handle}
          // Gemener direkt; andra tecken lämnas kvar så att regeln kan förklaras.
          onChangeText={(t) => setHandle(t.toLowerCase().slice(0, 40))}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={save}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={fieldStyles.input.color}
          accessibilityLabelledBy="handle-edit-label"
          accessibilityLabel={HANDLE_TEXT.label}
          style={[styles.input, { color: fieldStyles.input.color }]}
        />
      </View>
      {message ? (
        <Text style={styles.message} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
    </SheetContent>
  );
}

const useStyles = makeStyles((t) => ({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  at: {
    ...typography.headline,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
  },
  input: {
    ...typography.headline,
    fontFamily: fonts.ui400,
    flex: 1,
    height: '100%',
  },
  message: {
    ...typography.label,
    fontFamily: fonts.ui400,
    color: t.colors.textSecondary,
    marginTop: spacing.sm,
  },
}));
