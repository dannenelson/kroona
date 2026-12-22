// Kroonas riktlinjer (brief 145). Sidan skrivs separat (plan.md); länken och
// versionen finns här. Versionen måste vara samma som private.guidelines_version()
// i databasen: ändras den måste alla godkänna på nytt (arket vid start).
import * as WebBrowser from 'expo-web-browser';

import { GUIDELINES_URL } from './guidelinesConfig';

export { GUIDELINES_URL, GUIDELINES_VERSION } from './guidelinesConfig';

/** Öppnar riktlinjerna i appens webbläsare. Färgerna ur temat. */
export function openGuidelines(colors: { bg: string; textPrimary: string }) {
  void WebBrowser.openBrowserAsync(GUIDELINES_URL, { toolbarColor: colors.bg, controlsColor: colors.textPrimary }).catch(
    () => undefined,
  );
}
