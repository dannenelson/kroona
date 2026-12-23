// Visningsnamn (brief 134), från Inställningar → Konto och namnet på Profil.
// Reglerna ligger i lib/displayName.ts och speglas i databasen.
import { useState } from 'react';
import { useSnackbar } from '../Snackbar';
import ProfileFieldPage from './ProfileFieldPage';
import { usePanel } from './panelContext';
import { useOwnProfile, useProfileActions, type SaveResult } from '../../lib/db/profile';
import { DISPLAY_NAME_MAX, checkDisplayName, normalizeDisplayName } from '../../lib/displayName';
import { LOGIN_ERROR_TEXT } from '../../lib/auth';
import { MODERATION_TEXT, PAUSE_TEXT } from '../../lib/moderationErrors';
import { openContactMail } from '../../lib/contact';
import { GUIDELINES_TEXT, useGuidelinesPrompt } from '../auth/GuidelinesGate';

/** Texterna; går att byta här. */
export const NAME_TEXT = {
  title: 'Visningsnamn',
  hint: 'Visas på din profil och dina publika samlingar. Det kan vara ditt namn, ett smeknamn eller något du hittar på.',
  save: 'Spara',
  empty: 'Visningsnamnet kan inte vara tomt',
  length: `Använd högst ${DISPLAY_NAME_MAX} tecken.`,
  saved: 'Visningsnamnet är ändrat',
};

export default function NamePage() {
  const panel = usePanel();
  // Värdet när sidan öppnades: det sparade värdet ändras inte under skrivandet.
  const profile = useOwnProfile();
  const [current] = useState(profile?.name ?? '');
  const snackbar = useSnackbar();
  const { updateName } = useProfileActions();
  const [name, setName] = useState(current);
  // Ett konto utan namn börjar tomt: regeln visas först när man har skrivit eller försökt spara.
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<SaveResult | null>(null);
  const guidelines = useGuidelinesPrompt();
  const status = checkDisplayName(name);
  const changed = normalizeDisplayName(name) !== current;

  const save = async () => {
    setTouched(true);
    if (status !== 'ok' || !changed || busy) return;
    setBusy(true);
    const result = await updateName(name);
    setBusy(false);
    if (result !== 'ok') {
      setFailed(result);
      return;
    }
    panel.pop();
    snackbar.show({ icon: 'edited', text: NAME_TEXT.saved });
  };

  return (
    <ProfileFieldPage
      label={NAME_TEXT.title}
      value={name}
      onChangeText={(text) => {
        setName(text);
        setTouched(true);
        setFailed(null);
      }}
      autoCapitalize="words"
      hint={NAME_TEXT.hint}
      message={
        failed
          ? failedText(failed)
          : status === 'length'
            ? NAME_TEXT.length
            : status === 'empty' && touched
              ? NAME_TEXT.empty
              : null
      }
      messageAction={
        failed === 'guidelines'
          ? { label: GUIDELINES_TEXT.accept, onPress: guidelines.open }
          : failed === 'paused'
            ? { label: PAUSE_TEXT.contact, onPress: openContactMail }
            : undefined
      }
      saveLabel={NAME_TEXT.save}
      canSave={status === 'ok' && changed && !busy}
      onSave={save}
    />
  );
}

/** Felet under fältet: ordfiltret, riktlinjerna (brief 145) eller nätet. */
function failedText(result: SaveResult): string {
  return result === 'paused'
    ? MODERATION_TEXT.accountPaused
    : result === 'banned'
    ? MODERATION_TEXT.bannedWords
    : result === 'guidelines'
      ? MODERATION_TEXT.guidelines
      : LOGIN_ERROR_TEXT.network;
}
