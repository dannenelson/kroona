import { formatPrice } from '../../utils/format';

// Tider alltid i svensk tid, oavsett datorns tidszon (brief 106).
const TZ = 'Europe/Stockholm';
const dateTime = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ });
const date = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ });
const fullDateTime = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ });

export const fmtDateTime = (s: string | null | undefined) => (s ? dateTime.format(new Date(s)) : '–');
export const fmtDate = (s: string | null | undefined) => (s ? date.format(new Date(s)) : '–');
export const fmtFullDateTime = (s: string | null | undefined) => (s ? fullDateTime.format(new Date(s)) : '–');
export const fmtNumber = (n: number | null | undefined) => (n == null ? '–' : formatPrice(n));
/** Pris i öre → "1 599 kr" (design.md §4). */
export const fmtPrice = (minor: number | null | undefined) => (minor == null ? '–' : `${formatPrice(minor / 100)} kr`);

export function fmtDuration(from: string, to: string | null | undefined): string {
  if (!to) return '–';
  const s = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${s % 60} s`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

export const PHASES: Record<string, string> = {
  scan: 'Läser filen',
  select: 'Urval',
  load: 'Läser in',
  finish: 'Avslutar',
  images: 'Bilder',
  done: 'Klar',
};

export const STATUS: Record<string, string> = { running: 'Pågår', succeeded: 'Klar', failed: 'Fel' };

export const FORMATS: Record<string, string> = { awin_csv: 'Awin CSV', google_csv: 'Google CSV', google_xml: 'Google XML' };
export const TYPES: Record<string, string> = { network: 'Nätverk', direct: 'Direkt', manual: 'Manuell' };

/** En körning som inte ändrats på 15 minuter räknas som avbruten (samma som import-feed). */
export const isStale = (updatedAt: string) => Date.now() - Date.parse(updatedAt) > 15 * 60 * 1000;

// --- Köp och provision (brief 106) --------------------------------------------

/** Belopp i öre → "1 234,50 kr" (två decimaler, mellanrum). Annan valuta: "10,00 EUR". */
export function fmtMoney(minor: number | null | undefined, currency = 'SEK'): string {
  if (minor == null) return '–';
  const n = Number(minor);
  const abs = Math.abs(n);
  const whole = formatPrice(Math.floor(abs / 100));
  const cents = String(abs % 100).padStart(2, '0');
  return `${n < 0 ? '−' : ''}${whole},${cents} ${currency === 'SEK' ? 'kr' : currency}`;
}

/** 0.6 → "60,0 %". */
export const fmtPercent = (r: number | null | undefined) =>
  r == null ? '–' : `${(Number(r) * 100).toFixed(1).replace('.', ',')} %`;

/** Provisionssats 0.1 → "10 %". */
export const fmtRate = (r: number | null | undefined) =>
  r == null ? '–' : `${String(Math.round(Number(r) * 10000) / 100).replace('.', ',')} %`;

export const CONVERSION_STATUS: Record<string, string> = {
  pending: 'Pending', confirmed: 'Confirmed', cancelled: 'Cancelled', paid: 'Paid',
};
export const CHANNELS: Record<string, string> = { direct: 'Direkt', network: 'Nätverk', none: 'Ingen' };

/** Varför ett köp via nätverk saknar Kroona-klick (conversions.match_status). */
export const MATCH_STATUS: Record<string, string> = {
  matched: 'Matchat mot Kroonas klick',
  click_expired: 'Klicket var äldre än 30 dagar vid köpet',
  no_clickref: 'Awin skickade ingen clickref',
  unknown_clickref: 'Clickref finns inte i Kroonas klicklogg',
  wrong_organization: 'Klicket gick till en annan butik',
};

/** Avvisade rapporter (rapport 104), i klartext. */
export const REJECTION_REASONS: Record<string, string> = {
  bad_key: 'Nyckeln är fel eller saknas',
  unknown_click: 'Klicket finns inte hos Kroona',
  wrong_organization: 'Klicket gick till en annan butik',
  click_expired: 'Klicket är äldre än 30 dagar',
  duplicate_order: 'Ordern är redan rapporterad',
  invalid_payload: 'Kroppen saknar fält eller har fel format',
  unknown_order: 'Ordern finns inte hos Kroona',
  not_returnable: 'Köpet går inte att returnera längre',
  return_exceeds_value: 'Returen är större än köpets värde',
  duplicate_return: 'Returen är redan rapporterad',
};
export const ENDPOINTS: Record<string, string> = { conversion: 'Köp', return: 'Retur' };

export const ORIGINS: Record<string, string> = { product_detail: 'Produktdetalj', dialog: 'Kroona AI', web: 'Webben' };

export const PROBLEMS: Record<string, string> = {
  format: 'Okänt format',
  unknown_advertiser: 'Okänd annonsör',
  invalid_amount: 'Ogiltigt belopp',
  paid_conflict: 'Paid hos Kroona, ändrad hos Awin',
};

export const NETWORK_STATUS: Record<string, string> = {
  pending: 'Pending', approved: 'Approved', declined: 'Declined', deleted: 'Deleted',
};
