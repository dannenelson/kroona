// Kroonas riktlinjer (brief 145). Sidan skrivs separat (plan.md); länken och
// versionen finns här. Versionen måste vara samma som private.guidelines_version()
// i databasen: ändras den måste alla godkänna på nytt (arket vid start).
import * as WebBrowser from 'expo-web-browser';

export const GUIDELINES_URL = 'https://kroona.com/riktlinjer/';
export const GUIDELINES_VERSION = '2026-12';

/** Öppnar riktlinjerna i appens webbläsare. Färgerna ur temat. */
export function openGuidelines(colors: { bg: string; textPrimary: string }) {
  void WebBrowser.openBrowserAsync(GUIDELINES_URL, { toolbarColor: colors.bg, controlsColor: colors.textPrimary }).catch(
    () => undefined,
  );
}
