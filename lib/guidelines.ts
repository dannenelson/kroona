// Kroonas riktlinjer (brief 145). Sidan skrivs separat (plan.md); länken och
// versionen finns här. Versionen måste vara samma som private.guidelines_version()
// i databasen: ändras den måste alla godkänna på nytt (arket vid start).
import * as WebBrowser from 'expo-web-browser';

import { GUIDELINES_URL } from './guidelinesConfig';

export { GUIDELINES_URL, GUIDELINES_VERSION } from './guidelinesConfig';

/** Öppnar en sida i appens webbläsare (riktlinjerna, och policylänkarna i brief 149). Färgerna ur temat. */
export function openInAppBrowser(url: string, colors: { bg: string; textPrimary: string }) {
  void WebBrowser.openBrowserAsync(url, { toolbarColor: colors.bg, controlsColor: colors.textPrimary }).catch(() => undefined);
}

/** Öppnar riktlinjerna i appens webbläsare. Färgerna ur temat. */
export function openGuidelines(colors: { bg: string; textPrimary: string }) {
  openInAppBrowser(GUIDELINES_URL, colors);
}
