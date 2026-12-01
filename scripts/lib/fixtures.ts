// Påhittade användare som seed skapar (brief 86). Delas av seed och kontrollen.

/** Påhittade användare får e-post på en domän som aldrig kan ta emot post. */
export const TEST_DOMAIN = 'test.kroona.invalid';

/** Organisationen som får de två påhittade företagsanvändarna. */
export const MEMBER_ORG = 'store-nordic-nest';

/** En admin och en medlem, så att reglerna för medlemmar går att testa. */
export const COMPANY_USERS = [
  { slug: 'nordic-nest-admin', name: 'Testadmin Nordic Nest', role: 'admin' as const },
  { slug: 'nordic-nest-medlem', name: 'Testmedlem Nordic Nest', role: 'member' as const },
];
