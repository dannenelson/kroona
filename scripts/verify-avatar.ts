/// <reference types="node" />
// Enhetstest för personavatarerna (brief 123), körs av db:verify.
// - Färgvalet: samma id ger alltid samma färg, fasta värden låser hashen
//   (FNV-1a), och alla åtta färger används.
// - Initialen: första bokstaven eller siffran, versal, handle som reserv.
// - Paletten bär vit text (AA för stor text, minst 3:1).
import { avatarColorIndex, avatarInitial } from '../lib/avatar';
import { avatarPalette, avatarInk } from '../theme/colors';

type Report = (ok: boolean, label: string, detail?: string) => void;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

export function checkAvatar(report: Report) {
  const n = avatarPalette.length;
  const ids = ['3f2b8c1e-5d6a-4b7f-9c0e-1a2b3c4d5e6f', 'p-maja', 'a', ''];
  const stable = ids.every((id) => {
    const first = avatarColorIndex(id, n);
    return Array.from({ length: 50 }, () => avatarColorIndex(id, n)).every((i) => i === first);
  });
  report(stable, 'avatarens färg: samma id ger samma färg (50 anrop per id)');

  // Fasta värden: FNV-1a 32 bitar. Ändras hashen byter alla användare färg.
  const fixed: [string, number][] = [
    ['', 0x811c9dc5 % n],
    ['a', 0xe40c292c % n],
    ['foobar', 0xbf9cf968 % n],
  ];
  const fixedOk = fixed.every(([id, want]) => avatarColorIndex(id, n) === want);
  report(fixedOk, 'avatarens färg: fasta värden för FNV-1a ("", "a", "foobar")', fixed.map(([id]) => `${id || '""'}→${avatarColorIndex(id, n)}`).join(' '));

  const used = new Set(Array.from({ length: 400 }, (_, i) => avatarColorIndex(`user-${i}`, n)));
  report(used.size === n, `avatarens färg: alla ${n} färger används (400 id)`, `${used.size} av ${n}`);

  const cases: [Parameters<typeof avatarInitial>, string | undefined][] = [
    [['maja lind'], 'M'],
    [['@åsa'], 'Å'],
    [['🙂 erik'], 'E'],
    [['  ', 'kim'], 'K'],
    [['', null], undefined],
    [[null, '@@'], undefined],
    [['7even'], '7'],
  ];
  const bad = cases.filter(([args, want]) => avatarInitial(...args) !== want);
  report(bad.length === 0, 'avatarens initial: första bokstav eller siffra, versal, handle som reserv, annars ikon', bad.map(([a]) => JSON.stringify(a)).join(', '));

  const low = avatarPalette.map((c) => [c, contrast(c, avatarInk)] as const).filter(([, r]) => r < 3);
  report(
    low.length === 0,
    'avatarpaletten bär vit text (minst 3:1, AA stor text)',
    avatarPalette.map((c) => `${c} ${contrast(c, avatarInk).toFixed(2)}`).join(', '),
  );
}
