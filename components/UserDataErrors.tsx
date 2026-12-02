// Visar den befintliga snackbaren när en ändring i användardatan inte kunde
// sparas och rullades tillbaka (brief 88). Kontexterna ligger utanför
// SnackbarProvider, så felen kommer via onUserDataError i lib/db/userData.ts.
// Renderar ingenting själv.
import { useEffect } from 'react';
import { useSnackbar } from './Snackbar';
import { onUserDataError } from '../lib/db/userData';

export default function UserDataErrors() {
  const snackbar = useSnackbar();
  useEffect(() => onUserDataError((text) => snackbar.show({ icon: 'error', text })), [snackbar]);
  return null;
}
