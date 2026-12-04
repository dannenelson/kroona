import { formatPrice } from '../../utils/format';

const dateTime = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const date = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' });

export const fmtDateTime = (s: string | null | undefined) => (s ? dateTime.format(new Date(s)) : '–');
export const fmtDate = (s: string | null | undefined) => (s ? date.format(new Date(s)) : '–');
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
