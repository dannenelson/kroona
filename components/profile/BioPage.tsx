// Bio (brief 143), ett steg i Inställningar › Profil. Högst 160 tecken och 3
// radbrytningar, ingen formatering; tomt tar bort bion. Reglerna ligger i
// lib/social.ts och speglas i databasen.
import { useState } from 'react';
import { useSnackbar } from '../Snackbar';
import ProfileFieldPage from './ProfileFieldPage';
import { usePanel } from './panelContext';
import { useOwnProfile, useProfileActions } from '../../lib/db/profile';
import { BIO_MAX, BIO_MAX_BREAKS, checkBio, normalizeBio } from '../../lib/social';
import { LOGIN_ERROR_TEXT } from '../../lib/auth';

/** Texterna; går att byta här. */
export const BIO_TEXT = {
  title: 'Bio',
  hint: 'Kort om dig och det du sparar.',
  save: 'Spara',
  length: `Använd högst ${BIO_MAX} tecken.`,
  breaks: `Använd högst ${BIO_MAX_BREAKS} radbrytningar.`,
  saved: 'Bion är ändrad',
  removed: 'Bion är borttagen',
};

export default function BioPage() {
  const panel = usePanel();
  // Värdet när sidan öppnades: det sparade värdet ändras inte under skrivandet.
  const profile = useOwnProfile();
  const [current] = useState(profile?.bio ?? '');
  const snackbar = useSnackbar();
  const { updateBio } = useProfileActions();
  const [bio, setBio] = useState(current);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const status = checkBio(bio);
  const changed = normalizeBio(bio) !== current;
  const count = Array.from(normalizeBio(bio)).length;

  const save = async () => {
    if (status !== 'ok' || !changed || busy) return;
    setBusy(true);
    const ok = await updateBio(bio);
    setBusy(false);
    if (!ok) {
      setFailed(true);
      return;
    }
    panel.pop();
    snackbar.show({ icon: 'edited', text: normalizeBio(bio) ? BIO_TEXT.saved : BIO_TEXT.removed });
  };

  return (
    <ProfileFieldPage
      label={BIO_TEXT.title}
      value={bio}
      onChangeText={(text) => {
        setBio(text);
        setFailed(false);
      }}
      autoCapitalize="sentences"
      multiline
      counter={`${count}/${BIO_MAX}`}
      hint={BIO_TEXT.hint}
      message={failed ? LOGIN_ERROR_TEXT.network : status === 'length' ? BIO_TEXT.length : status === 'breaks' ? BIO_TEXT.breaks : null}
      saveLabel={BIO_TEXT.save}
      canSave={status === 'ok' && changed && !busy}
      onSave={save}
    />
  );
}
