// Portalens tema (brief 102, design.md §12): allt läses ur appens theme/,
// inga egna färgvärden. Skrivs som CSS-variabler för ljust och mörkt tema.
// Portalens egna storlekar (täthet, menyrader) är §12:s och använder appens
// typografisteg där de finns.
import { darkColors, lightColors, type ColorRoles } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import { fontWeights, typography } from '../../theme/typography';
import sans400 from '../../node_modules/@expo-google-fonts/google-sans-flex/400Regular/GoogleSansFlex_400Regular.ttf?url';
import sans500 from '../../node_modules/@expo-google-fonts/google-sans-flex/500Medium/GoogleSansFlex_500Medium.ttf?url';
import sans600 from '../../node_modules/@expo-google-fonts/google-sans-flex/600SemiBold/GoogleSansFlex_600SemiBold.ttf?url';

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const vars = (c: ColorRoles) => Object.entries(c).map(([k, v]) => `--${kebab(k)}: ${v};`).join('\n');
const px = (n: number) => `${n}px`;

function face(family: string, url: string, weight: number) {
  return `@font-face { font-family: '${family}'; src: url('${url}') format('truetype'); font-weight: ${weight}; font-display: swap; }`;
}

// Storlek, radhöjd, vikt och spärrning ur appens stilar (bara Google Sans Flex, brief 120).
const type = (name: keyof typeof typography) => {
  const t = typography[name] as { fontFamily: keyof typeof fontWeights; fontSize?: number; lineHeight?: number; letterSpacing?: number };
  const k = kebab(name);
  return `--type-${k}-size: ${px(t.fontSize ?? 15)}; --type-${k}-line: ${px(t.lineHeight ?? 22)}; --type-${k}-weight: ${fontWeights[t.fontFamily]}; --type-${k}-tracking: ${px(t.letterSpacing ?? 0)};`;
};

export const themeCss = `
${face('Google Sans Flex', sans400, 400)}
${face('Google Sans Flex', sans500, 500)}
${face('Google Sans Flex', sans600, 600)}
:root {
  --font-ui: 'Google Sans Flex', system-ui, -apple-system, sans-serif;
  ${type('display')}
  ${type('headline')}
  ${type('body')}
  ${type('label')}
  ${type('caption')}
  ${type('cardTitle')}
  ${Object.entries(spacing).filter(([, v]) => typeof v === 'number').map(([k, v]) => `--space-${kebab(k)}: ${px(v as number)};`).join(' ')}
  --radius-control: ${px(radius.control)};
  --radius-card: ${px(radius.card)};
  --radius-tile: ${px(radius.tile)};
  --radius-full: ${px(radius.full)};
  /* Portalens egna mått (design.md §12). */
  --sidebar-width: 236px;
  --menu-row: 36px;
  --control-height: 44px;
  --icon-size: 18px;
  --table-radius: 12px;
  color-scheme: light;
  ${vars(lightColors)}
}
:root[data-theme='dark'] { color-scheme: dark; ${vars(darkColors)} }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) { color-scheme: dark; ${vars(darkColors)} }
}
`;

export function injectTheme() {
  const style = document.createElement('style');
  style.dataset.kroona = 'theme';
  style.textContent = themeCss;
  document.head.prepend(style);
}

export type ThemeChoice = 'system' | 'light' | 'dark';
const KEY = 'kroona-portal-theme';

export function readThemeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function applyThemeChoice(choice: ThemeChoice) {
  if (choice === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', choice);
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Privat läge: valet gäller bara den här sidvisningen.
  }
}
