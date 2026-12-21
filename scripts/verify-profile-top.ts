/// <reference types="node" />
// Enhetstest för bio och sociala kanaler (brief 143), körs av db:verify.
// Samma fall som databasens trigger (private.check_profile_extras) kontrolleras i
// verify-db.ts mot databasen.
import { checkBio, checkSocial, normalizeBio, normalizeSocial, SOCIAL_INFO } from '../lib/social';

export function checkProfileTopRules(report: (ok: boolean, label: string, detail?: string) => void) {
  report(normalizeBio('  hej\r\ndå \n') === 'hej\ndå', 'bio: kanterna trimmas och radslut blir \\n');
  const bio: [string, string][] = [
    ['', 'ok'],
    ['a'.repeat(160), 'ok'],
    ['a'.repeat(161), 'length'],
    ['🙂'.repeat(160), 'ok'],
    ['a\nb\nc\nd', 'ok'],
    ['a\nb\nc\nd\ne', 'breaks'],
  ];
  const badBio = bio.filter(([text, want]) => checkBio(text) !== want);
  report(badBio.length === 0, 'bio: högst 160 tecken (som char_length) och 3 radbrytningar', badBio.map(([t]) => JSON.stringify(t.slice(0, 12))).join(', '));

  report(normalizeSocial('  @Maja.Lind ') === 'maja.lind', 'sociala kanaler: @ och kanter bort, gemener');
  const social: [keyof typeof SOCIAL_INFO, string, string][] = [
    ['instagram', 'maja.lind', 'ok'],
    ['instagram', '@maja_lind', 'ok'],
    ['instagram', 'a', 'ok'],
    ['instagram', '.maja', 'invalid'],
    ['instagram', 'maja.', 'invalid'],
    ['instagram', 'ma..ja', 'invalid'],
    ['instagram', 'maja lind', 'invalid'],
    ['instagram', 'a'.repeat(31), 'invalid'],
    ['instagram', '', 'empty'],
    ['tiktok', 'a', 'invalid'],
    ['tiktok', 'maja.lind', 'ok'],
    ['tiktok', 'maja.', 'invalid'],
    ['tiktok', 'a'.repeat(25), 'invalid'],
    ['pinterest', 'majalind', 'ok'],
    ['pinterest', 'maja.lind', 'invalid'],
    ['pinterest', 'ab', 'invalid'],
    ['youtube', 'maja-lind', 'ok'],
    ['youtube', 'https://youtube.com/@maja', 'invalid'],
    ['youtube', 'åsa', 'invalid'],
  ];
  const badSocial = social.filter(([service, text, want]) => checkSocial(service, text) !== want);
  report(badSocial.length === 0, 'sociala kanaler: tecken och längd per tjänst', badSocial.map(([s, t]) => `${s}:${t}`).join(', '));

  report(
    SOCIAL_INFO.instagram.url('maja.lind') === 'https://www.instagram.com/maja.lind/' &&
      SOCIAL_INFO.tiktok.url('maja') === 'https://www.tiktok.com/@maja' &&
      SOCIAL_INFO.pinterest.url('maja') === 'https://www.pinterest.com/maja/' &&
      SOCIAL_INFO.youtube.url('maja-lind') === 'https://www.youtube.com/@maja-lind',
    'sociala kanaler: adresserna byggs ur användarnamnet',
  );
}
