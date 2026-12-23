// Användarnamn i Inställningar → Konto (brief 91). Kontrollen sker medan man
// skriver: efter en kort paus frågar databasen (handle_available) om det är
// ledigt, och tecken och längd kontrolleras direkt. Den unika regeln i
// databasen är sista spärren. Ett handle som användaren själv valt fylls
// aldrig om automatiskt.
import { useEffect, useState } from 'react';
import { useSnackbar } from '../Snackbar';
import ProfileFieldPage from './ProfileFieldPage';
import { usePanel } from './panelContext';
import { checkHandle, useOwnProfile, useProfileActions, type HandleCheck } from '../../lib/db/profile';
import { LOGIN_ERROR_TEXT } from '../../lib/auth';
import { MODERATION_TEXT, PAUSE_TEXT } from '../../lib/moderationErrors';
import { openContactMail } from '../../lib/contact';
import { GUIDELINES_TEXT, useGuidelinesPrompt } from '../auth/GuidelinesGate';

/** Texterna; går att byta här. */
export const HANDLE_TEXT = {
  title: 'Användarnamn',
  label: 'Användarnamn',
  save: 'Spara',
  ok: 'Ledigt',
  taken: 'Användarnamnet är upptaget.',
  invalid: 'Använd bara a–z och 0–9.',
  length: 'Använd 3–30 tecken.',
  saved: (handle: string) => `Ditt användarnamn är nu @${handle}`,
};

/** Paus innan databasen tillfrågas (ms). */
const CHECK_DELAY = 400;

export default function HandlePage() {
  const panel = usePanel();
  // Värdet när sidan öppnades: det sparade värdet ändras inte under skrivandet.
  const profile = useOwnProfile();
  const [current] = useState(profile?.handle ?? '');
  const snackbar = useSnackbar();
  const { updateHandle } = useProfileActions();
  const [handle, setHandle] = useState(current);
  const [status, setStatus] = useState<HandleCheck | 'checking' | 'same' | null>('same');
  const [error, setError] = useState<string | null>(null);
  const guidelines = useGuidelinesPrompt();
  const [busy, setBusy] = useState(false);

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
    if (handle.length < 3 || handle.length > 30) {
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
    if (status !== 'ok' || busy) return;
    setBusy(true);
    const result = await updateHandle(handle);
    setBusy(false);
    if (result === 'ok') {
      panel.pop();
      snackbar.show({ icon: 'edited', text: HANDLE_TEXT.saved(handle) });
    } else if (result === 'taken') setStatus('taken');
    else if (result === 'invalid') setStatus('invalid');
    else if (result === 'guidelines') setError(MODERATION_TEXT.guidelines);
    else if (result === 'paused') setError(MODERATION_TEXT.accountPaused);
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
    <ProfileFieldPage
      label={HANDLE_TEXT.label}
      prefix="@"
      value={handle}
      // Gemener direkt; andra tecken lämnas kvar så att regeln kan förklaras.
      onChangeText={(t) => setHandle(t.toLowerCase().slice(0, 40))}
      autoCapitalize="none"
      message={message}
      messageAction={
        error === MODERATION_TEXT.guidelines
          ? { label: GUIDELINES_TEXT.accept, onPress: guidelines.open }
          : error === MODERATION_TEXT.accountPaused
            ? { label: PAUSE_TEXT.contact, onPress: openContactMail }
            : undefined
      }
      saveLabel={HANDLE_TEXT.save}
      canSave={status === 'ok' && !busy}
      onSave={save}
    />
  );
}
