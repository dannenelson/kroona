// Pausat konto (brief 149): snackbaren "Ditt konto är pausat." med Kontakta
// oss, där något stoppas och det inte finns en rad för felet. Läget läses om,
// så att raden i profilpanelen kommer direkt.
import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from './Snackbar';
import { MODERATION_TEXT, PAUSE_TEXT } from '../lib/moderationErrors';
import { openContactMail } from '../lib/contact';
import { refreshAccountPause } from '../lib/db/accountPause';
import { currentUserId } from '../lib/session';

export function usePausedSnackbar() {
  const snackbar = useSnackbar();
  const queryClient = useQueryClient();
  return useCallback(() => {
    refreshAccountPause(queryClient, currentUserId());
    snackbar.show({ icon: 'error', text: MODERATION_TEXT.accountPaused, action: { label: PAUSE_TEXT.contact, onPress: openContactMail } });
  }, [snackbar, queryClient]);
}
