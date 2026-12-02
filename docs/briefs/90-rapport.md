# Rapport brief 90: logga ut och radera konto

Ett riktigt konto kan logga ut, och alla kan radera sitt konto med all sin data. Hem visar rätt avatar och hälsning. Steg C (88–90) är därmed byggt.

- `tsc --noEmit` är utan fel.
- Metro visar inga nya varningar.
- `npm run db:verify` ger bara ✅.
- Allt är committat och pushat, en commit per del.

## Vad som byggdes

| Commit | Del | Vad |
|---|---|---|
| `4fecbd4` | 1. Databas | **Edge Function `delete-account`** (deployad): <br>• Läser användaren ur JWT:n med `getUser` och tar aldrig emot ett id. <br>• Tar bort användaren med `auth.admin.deleteUser`. <br>• Ett anrop utan användar-JWT ger 401. <br><br>**Kaskad:** allt användaren äger följer med via `on delete cascade` (profil, listor och deras innehåll, sparat, följningar, medlemskap och `private.ai_usage`). Det har jag kontrollerat för alla foreign keys mot `auth.users`. <br><br>**Migrationen `follow_cleanup`:** triggrar tar bort andras följningar av en raderad person eller samling. `follows.target_id` saknar foreign key, så de raderna hade annars blivit kvar. <br><br>**`db:verify`** raderar ett riktigt konto och en gäst (17 rader vardera, inklusive en annan användares följningar) och ser att 0 rader finns kvar. Briefen och avsnitt H3 i `spec-forslag.md` ingår i commiten. |
| `bb81a61` | 2. Appen | **Profil:** Logga ut längst ned, bara för riktiga konton. <br>**Inställningar:** sektionen Konto med Radera konto, eller Radera mina data för en gäst. <br>**Bekräftelser:** `Alert` med ett destruktivt val, samma mönster som arkivets "Rensa allt?". <br><br>**Efteråt:** <br>• Utloggningen gäller bara den här enheten. <br>• Lokal data rensas (`lib/localData.ts`), och arkivet, senast öppnade samling och den mjuka frågan nollställs i minnet. <br>• Användarcachen töms. <br>• En ny anonym session skapas, med förvalt följda. |
| `ff08a9c` | 3. Hem | `useProfileDisplay()` delas av Profil och Hem. <br>• Avataren visar personikonen för en gäst och initialen för ett riktigt konto. <br>• Hälsningen tar förnamnet för ett riktigt konto med namn, och ingen namndel för en gäst eller ett konto utan namn ("Hej igen"). <br>• Hem använder inte längre dummyanvändaren. |
| (denna) | 4. Dokument | **`fas05-datamodell.md`:** <br>• Beslut 7: återkallelsen av Apple-token görs i steg F. <br>• Statusraden: "Steg C byggt (88–90)". <br>• Tillägg vid bygget: `delete-account` och följ-städningen. <br><br>**`plan.md`:** <br>• Steg C är klart. <br>• Steg F har fått uppgiften om Apple-token och .p8-nyckeln. |

**Verifierat:**
- Med ett skript genom `lib/auth.ts` mot databasen:
  - Ett riktigt testkonto loggar ut och får en ny anonym session med ett annat id.
  - Arkivet, senast öppnade samling och den mjuka frågan rensas, medan temat och vyvalet ligger kvar.
  - Den nya gästen har tomt sparat och nio förvalt följda.
  - Kontots data finns kvar efter utloggningen.
  - Gästen och sedan det riktiga kontot raderas, med 0 rader kvar.
- I simulatorn (gäst):
  - Hem visar personikonen och "Hej igen".
  - Profil visar ingen Logga ut-rad.
  - Inställningar visar "Radera mina data".

## Mina egna beslut

1. **Placering:**
   - Logga ut ligger i en egen sektion längst ned i Profil, med ikonen `log-out`.
   - Konto ligger i Inställningar efter Om och före Utvecklare, så att dev-sektionen alltid ligger sist. Ikonen är `trash`.
2. **Utloggningen gäller bara enheten** (`scope: 'local'`). Andra enheter förblir inloggade.
3. **Texterna** står som konstanter i `app/me.tsx` och `app/settings.tsx`:
   - **Utloggning:**
     - Bekräftelse: "Logga ut?" / "Det du sparat finns kvar i ditt konto. Dialoger och sökningar på den här enheten tas bort."
     - Knappar: Avbryt / Logga ut.
     - Snackbar: "Du är utloggad".
   - **Radering, riktigt konto:**
     - Bekräftelse: "Radera kontot?" / "Det du sparat, dina listor och önskelistor, det du följer och din profil tas bort. Dialoger och sökningar på den här enheten tas också bort. Det går inte att ångra."
     - Knappar: Avbryt / Radera.
     - Snackbar: "Ditt konto är raderat".
   - **Radering, gäst:**
     - Bekräftelse: "Radera din data?" med samma text utan profilen.
     - Snackbar: "Din data är raderad".
   - **Fel:** "Det gick inte att radera. Kontrollera uppkopplingen och försök igen." Då rensas ingenting.
4. **Nycklar som rensas:**
   - `archive` och `recentSearches`.
   - `loginPromptDismissed`.
   - `lastOpenedCollection` och `lastOpenedCollectionAt`.
   - `migratedToSupabase.v1`.
   - De gamla nycklarna från före 88 (`savedProductIds`, `userCollections`, `followedCollectionIds`, `followedPeopleIds`), om de finns kvar. Annars skulle en ny gäst kunna få den förra användarens data via importen.
5. **Nycklar som ligger kvar:** `themePreference` och `savedViewMode`. Vyvalet i Sparat hör till enheten, precis som temat.
6. **Hälsningen utan namn:** namnet tas bort med kommat framför, så att "Tidig start, {namn}?" blir "Tidig start?". "Nattugglan {namn}" blir bara "Nattugglan". Säg till om den raden ska få en egen variant.
7. **Konto utan namn:** visas som "Kroona-användare", med initialen K, och får hälsningen utan namn.

## Testlista för Daniel på telefonen

1. **Logga ut och in igen:**
   - Logga ut i Profil. Appen ska se ut som för en ny gäst, med arkivet tomt och förvalt följda.
   - Logga in igen med samma konto. Det sparade, listorna och följningarna ska vara tillbaka.
2. **Radera ett testkonto:**
   - Logga in med en testadress, spara något och radera kontot i Inställningar → Konto.
   - Snackbaren ska visas, och kontot ska vara borta i Studio.
3. **Radera som gäst:** "Radera mina data" ska ge en ny tom gäst.
4. **Apple och e-post med samma adress:**
   - Logga in med Apple och dela den riktiga e-posten. Logga ut och logga in med e-post med samma adress. Det ska bli samma konto.
   - Med dold adress hos Apple blir det ett eget konto, och det är rätt.
5. **Hem:** för ett riktigt konto med namn ska avataren visa initialen och hälsningen förnamnet.

## Fynd utanför uppgiften

- **Kvarvarande testkonto:** mitt utloggningstest lämnade en ny gäst kvar, `feb9d179`. Den är borttagen. Ingen annan rest från testerna finns kvar.
- **Profil** visar "Gäst" en kort stund medan ett riktigt kontos profil hämtas efter start.
- **`data/user.ts` (`DUMMY_USER`)** används inte längre av appen.
- **`CLAUDE.md`** beskriver fortfarande patchen för screen-transitions med de gamla namnen (fynd från 89).
- **`assets/svg/icons/notification-filled.svg`** är ändrad i arbetsträdet av någon annan. Jag har inte rört den.
