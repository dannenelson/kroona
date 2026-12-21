// Sociala kanaler på profilen (brief 143, wireframes §4): ett användarnamn per
// tjänst, utan @ och utan adress. Samma regler som i databasen
// (private.social_username_valid i 20261221140000_profile_top.sql); håll dem lika.
import type { BrandIconName } from '../components/brandIconRegistry';

export type SocialService = 'instagram' | 'tiktok' | 'pinterest' | 'youtube';
export type SocialLinks = Partial<Record<SocialService, string>>;

/** Ordningen på profilen och i steget. */
export const SOCIAL_SERVICES: readonly SocialService[] = ['instagram', 'tiktok', 'pinterest', 'youtube'];

export const SOCIAL_INFO: Record<
  SocialService,
  { label: string; icon: BrandIconName; pattern: RegExp; rule: string; url: (username: string) => string }
> = {
  instagram: {
    label: 'Instagram',
    icon: 'some-instagram',
    // 1–30: a–z 0–9 . _, inte punkt först eller sist och inte två i rad.
    pattern: /^(?!.*\.\.)[a-z0-9_](?:[a-z0-9._]{0,28}[a-z0-9_])?$/,
    rule: 'Högst 30 tecken: a–z, 0–9, punkt och understreck. Inte punkt först eller sist.',
    url: (u) => `https://www.instagram.com/${encodeURIComponent(u)}/`,
  },
  tiktok: {
    label: 'TikTok',
    icon: 'some-tiktok',
    // 2–24: a–z 0–9 . _, inte punkt sist.
    pattern: /^[a-z0-9._]{1,23}[a-z0-9_]$/,
    rule: '2–24 tecken: a–z, 0–9, punkt och understreck. Inte punkt sist.',
    url: (u) => `https://www.tiktok.com/@${encodeURIComponent(u)}`,
  },
  pinterest: {
    label: 'Pinterest',
    icon: 'some-pinterest',
    // 3–30: a–z 0–9 _.
    pattern: /^[a-z0-9_]{3,30}$/,
    rule: '3–30 tecken: a–z, 0–9 och understreck.',
    url: (u) => `https://www.pinterest.com/${encodeURIComponent(u)}/`,
  },
  youtube: {
    label: 'YouTube',
    icon: 'some-youtube',
    // Handtaget, 3–30: a–z 0–9 . _ -, inte punkt först eller sist.
    pattern: /^[a-z0-9_-][a-z0-9._-]{1,28}[a-z0-9_-]$/,
    rule: '3–30 tecken: a–z, 0–9, punkt, bindestreck och understreck. Inte punkt först eller sist.',
    url: (u) => `https://www.youtube.com/@${encodeURIComponent(u)}`,
  },
};

/** Som databasen: kanterna bort, ett inledande @ bort, gemener. */
export function normalizeSocial(text: string): string {
  return text.trim().replace(/^@/, '').toLowerCase();
}

/** 'empty' tar bort kanalen. */
export function checkSocial(service: SocialService, text: string): 'ok' | 'empty' | 'invalid' {
  const username = normalizeSocial(text);
  if (!username) return 'empty';
  return SOCIAL_INFO[service].pattern.test(username) ? 'ok' : 'invalid';
}

/** Bara kända tjänster med giltiga namn, i profilens ordning (data från databasen). */
export function socialEntries(links: unknown): { service: SocialService; username: string }[] {
  if (!links || typeof links !== 'object') return [];
  const record = links as Record<string, unknown>;
  return SOCIAL_SERVICES.flatMap((service) => {
    const value = record[service];
    if (typeof value !== 'string') return [];
    const username = normalizeSocial(value);
    return SOCIAL_INFO[service].pattern.test(username) ? [{ service, username }] : [];
  });
}

/** Bio (brief 143): högst 160 tecken och 3 radbrytningar. Samma regler som i databasen. */
export const BIO_MAX = 160;
export const BIO_MAX_BREAKS = 3;

export function normalizeBio(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/^[ \t\n]+|[ \t\n]+$/g, '');
}

export function checkBio(text: string): 'ok' | 'length' | 'breaks' {
  const bio = normalizeBio(text);
  // Tecken som i databasen (char_length), inte UTF-16-enheter.
  if (Array.from(bio).length > BIO_MAX) return 'length';
  if ((bio.match(/\n/g) ?? []).length > BIO_MAX_BREAKS) return 'breaks';
  return 'ok';
}
