/// <reference types="node" />
// Enhetstest för visningsnamnets regler (brief 134), körs av db:verify.
import { checkDisplayName, normalizeDisplayName } from '../lib/displayName';

export function checkDisplayNameRules(report: (ok: boolean, label: string, detail?: string) => void) {
  report(normalizeDisplayName('  Åsa   Öberg \n') === 'Åsa Öberg', 'visningsnamn: mellanslag i kanterna tas bort och flera i rad blir ett');
  const cases: [string, string][] = [
    ['', 'empty'],
    ['   ', 'empty'],
    ['Å', 'ok'],
    ['🙂'.repeat(40), 'ok'],
    ['a'.repeat(40), 'ok'],
    ['a'.repeat(41), 'length'],
    [`  ${'a'.repeat(40)}  `, 'ok'],
  ];
  const bad = cases.filter(([text, want]) => checkDisplayName(text) !== want);
  report(bad.length === 0, 'visningsnamn: 1–40 tecken efter trim, emoji räknas som i databasen', bad.map(([t]) => JSON.stringify(t)).join(', '));
}
