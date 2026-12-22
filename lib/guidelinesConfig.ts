// Riktlinjernas adress och version (brief 145), utan beroenden till Expo, så
// att även skript i Node (db:verify) kan läsa dem. Versionen måste vara samma
// som private.guidelines_version() i databasen.
export const GUIDELINES_URL = 'https://kroona.com/riktlinjer/';
export const GUIDELINES_VERSION = '2026-12';
