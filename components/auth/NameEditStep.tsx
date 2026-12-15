// Visningsnamn (brief 134), från Inställningar → Konto och namnet på Profil.
// Reglerna ligger i lib/displayName.ts och speglas i databasen.
import { useState } from 'react';
import { useSheet, type SheetStep } from '../Sheet';
import { useSnackbar } from '../Snackbar';
import ProfileFieldStep from './ProfileFieldStep';
import { useProfileActions } from '../../lib/db/profile';
import { DISPLAY_NAME_MAX, checkDisplayName, normalizeDisplayName } from '../../lib/displayName';
import { LOGIN_ERROR_TEXT } from '../../lib/auth';

/** Texterna i arket; går att byta här. */
export const NAME_TEXT = {
  title: 'Visningsnamn',
  hint: 'Visas på din profil och dina publika samlingar. Det kan vara ditt namn, ett smeknamn eller något du hittar på.',
  save: 'Spara',
  empty: 'Visningsnamnet kan inte vara tomt',
  length: `Använd högst ${DISPLAY_NAME_MAX} tecken.`,
  saved: 'Visningsnamnet är ändrat',
};

export function makeNameEditStep(current: string): SheetStep {
  return { title: NAME_TEXT.title, render: () => <NameEditStep current={current} /> };
}

function NameEditStep({ current }: { current: string }) {
  const sheet = useSheet();
  const snackbar = useSnackbar();
  const { updateName } = useProfileActions();
  const [name, setName] = useState(current);
  // Ett konto utan namn börjar tomt: regeln visas först när man har skrivit eller försökt spara.
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const status = checkDisplayName(name);
  const changed = normalizeDisplayName(name) !== current;

  const save = async () => {
    setTouched(true);
    if (status !== 'ok' || !changed || busy) return;
    setBusy(true);
    const ok = await updateName(name);
    setBusy(false);
    if (!ok) {
      setFailed(true);
      return;
    }
    sheet.close();
    snackbar.show({ icon: 'edited', text: NAME_TEXT.saved });
  };

  return (
    <ProfileFieldStep
      label={NAME_TEXT.title}
      value={name}
      onChangeText={(text) => {
        setName(text);
        setTouched(true);
        setFailed(false);
      }}
      autoCapitalize="words"
      hint={NAME_TEXT.hint}
      message={
        failed
          ? LOGIN_ERROR_TEXT.network
          : status === 'length'
            ? NAME_TEXT.length
            : status === 'empty' && touched
              ? NAME_TEXT.empty
              : null
      }
      saveLabel={NAME_TEXT.save}
      canSave={status === 'ok' && changed && !busy}
      onSave={save}
    />
  );
}
