# Brief 148: tillbaka till Hem efter inloggning, utloggning och radering

*Från Claude (tråden steg F), 2026-12-22. Fynd av Daniel i testet av brief 147. Fas 0.5.*

**Mål:** när kontot byts stängs profilpanelen och man står på Hem, i stället för kvar i en panel som visar fel innehåll.

**Läs först:** `components/profile/ProfileHome.tsx`, `DeleteAccountPage.tsx`, `ProfilePanel.tsx` (`close`, `leave`), `components/auth/LoginStep.tsx`, `components/auth/useRequireAccount.ts`, `lib/profilePanel.ts`.

## Så är det i dag
- **Inloggning från panelen:** arket stängs, men panelen ligger kvar öppen.
- **Radering:** `panel.pop()` går ett steg tillbaka, till Konto eller Inställningar, som då ritas för en gäst.
- **Utloggning:** panelen ligger kvar öppen med gästens innehåll.

## Gör
1. **Logga in från panelens rad** ("Logga in eller skapa konto"): arket och panelen stängs i samma rörelse, och snackbaren visas över Hem. Gäller både Apple och e-post, nytt och befintligt konto.
2. **Radera konto och Radera mina data:** panelen stängs, man står på **Hem** och ser snackbaren. Vid `not_revoked` visas dialogrutan när panelen är stängd.
3. **Logga ut:** samma sak som i 2.
4. **Till Hem på riktigt:** panelen kan vara öppnad från en annan skärm (t.ex. den egna profilen via Redigera profil). Efter radering och utloggning ska skärmar som ligger ovanpå flikarna stängas och fliken Hem vara vald, så att inget från det gamla kontot ligger kvar bakom. Gör bytet medan panelen täcker, så att det inte syns som en egen rörelse.
5. **En gemensam funktion** för 2 och 3, inte två kopior.
6. **Misslyckas raderingen** ligger panelen kvar på samma sida med felet, som i dag.
7. **Under väntan:** sidan ska inte hinna ritas om till gästens innehåll innan panelen stängs.

## Oförändrat
- Inloggning från andra ställen (reservera, följ en person, skapa samling, publik profil) fortsätter med det man höll på med. `useRequireAccount` och `usePublicGate` ska inte ändras.
- Inga nya texter. Inga ändringar i Edge Functions, databasen, `app.json` eller `package.json`.

## Klart när
- [ ] `npx tsc --noEmit`, Metro och `npm run check:no-expo` är gröna.
- [ ] Provat i simulatorn om det går: utloggning och radering som gäst.
- [ ] `wireframes.md` §9 och `plan.md` uppdaterade.

## Rapport och commit
`docs/briefs/148-rapport.md` med **egna beslut** och fynd. Committa och pusha när allt är grönt, med den här briefen.

## Teststeg
1. Logga in med Apple från panelen: Hem utan panel, med snackbaren.
2. Logga in med e-post från panelen: samma sak.
3. Visa profil › Redigera profil › tillbaka till panelens första sida › Logga ut: Hem utan panel, och ingen profil kvar bakom.
4. Radera kontot: Hem utan panel, med snackbaren.
5. Som gäst, Radera mina data: samma sak.
6. Som gäst, Reservera på en delad lista: efter inloggningen landar man i listan, som förut.
