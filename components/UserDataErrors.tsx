// Visar den befintliga snackbaren när en ändring i användardatan inte kunde
// sparas och rullades tillbaka (brief 88). Kontexterna ligger utanför
// SnackbarProvider, så felen kommer via onUserDataError i lib/db/userData.ts.
// Renderar ingenting själv.
import { useEffect } from 'react';
import { useSnackbar } from './Snackbar';
import { onUserDataError } from '../lib/db/userData';
import { isAccountPaused, isGuidelinesRequired } from '../lib/moderationErrors';
import { usePausedSnackbar } from './usePausedSnackbar';

export default function UserDataErrors() {
  const snackbar = useSnackbar();
  const showPaused = usePausedSnackbar();
  // Riktlinjerna (brief 145b) visas av GuidelinesGate, med knappen till arket.
  // Pausat konto (brief 149): texten och Kontakta oss.
  useEffect(
    () =>
      onUserDataError((text, error) => {
        if (isGuidelinesRequired(error)) return;
        if (isAccountPaused(error)) showPaused();
        else snackbar.show({ icon: 'error', text });
      }),
    [snackbar, showPaused],
  );
  return null;
}
