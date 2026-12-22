// Den egna profilen i Profildetalj (brief 141): routen /profile/me. Ägaren ser
// sin sida även när profilen är privat och därför inte finns bland de publika
// personerna.
export const OWN_PROFILE_ID = 'me';

/**
 * Profilens adress (brief 144a): /profile/<användarnamn> för alla profiler.
 * Påhittade personers gamla slug (/profile/maja) leder fortfarande rätt, se
 * app/profile/[id].tsx.
 */
export function profileParam(person: { id: string; handle: string }): string {
  return person.handle || person.id;
}
