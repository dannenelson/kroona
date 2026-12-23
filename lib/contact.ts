// Kontakta oss (brief 145, 149): mejlappen med Kroonas adress. Används i Hjälp
// och där ett pausat konto stoppas.
import { Linking } from 'react-native';

export const CONTACT_EMAIL = 'info@kroona.com';

export function openContactMail(): void {
  void Linking.openURL(`mailto:${CONTACT_EMAIL}`).catch(() => undefined);
}
