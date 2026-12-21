import type { Person } from '../types/catalog';
import { CATALOG } from './products';

// Omslagsbild för seed (brief 143): en av katalogens produktbilder, som
// samlingarnas omslag. Seed laddar upp filen och sparar adressen i cover_url.
const productImage = (id: string) => CATALOG.find((p) => p.id === id)?.imageUrl as unknown as string;

// Personer man kan följa (brief 37). DUMMYDATA (Fas 0): påhittade personer,
// inga konton. Riktig social funktion (konton, feed, notiser) är Fas 1+.
export const PEOPLE: Person[] = [
  {
    id: 'p-maja',
    kind: 'person',
    name: 'Maja Lind',
    handle: 'majalind',
    bio: 'Samlar tidlösa plagg och begagnade fynd.\nMest ull, linne och jordnära färger.',
    initial: 'ML',
    // Brief 143: omslagsbild och kanaler, så att toppen går att se utan inloggning.
    // Användarnamnen är påhittade demonamn (kontona finns troligen inte).
    coverUrl: productImage('1'),
    social: [
      { service: 'instagram', username: 'kroonademo.maja' },
      { service: 'pinterest', username: 'kroonademo_maja' },
    ],
    followers: 1240,
  },
  {
    id: 'p-oskar',
    kind: 'person',
    name: 'Oskar Berg',
    handle: 'oskarberg',
    bio: 'Inreder små ytor. Skandinaviskt, funktionellt och gärna andra hand.',
    initial: 'OB',
    coverUrl: productImage('20'),
    social: [
      { service: 'tiktok', username: 'kroonademo.oskar' },
      { service: 'youtube', username: 'kroonademo-oskar' },
    ],
    followers: 860,
  },
  {
    id: 'p-sara',
    kind: 'person',
    name: 'Sara Nilsson',
    handle: 'saranilsson',
    bio: 'Urban stil på budget. Delar det jag faktiskt använder.',
    initial: 'SN',
    followers: 2310,
  },
  {
    id: 'p-ali',
    kind: 'person',
    name: 'Ali Haddad',
    handle: 'alihaddad',
    bio: 'Löpning, friluft och kläder som håller länge.',
    initial: 'AH',
    followers: 540,
  },
  {
    id: 'p-elin',
    kind: 'person',
    name: 'Elin Ek',
    handle: 'elinek',
    bio: 'Minimalism i garderob och hem.',
    initial: 'EE',
    followers: 3080,
  },
];
