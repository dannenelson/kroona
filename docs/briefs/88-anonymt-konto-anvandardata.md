# Brief 88 — Anonymt konto och användardatan till Supabase

**Mål:** Varje installation får ett anonymt konto i Supabase vid start. Sparade produkter, egna samlingar och önskelistor samt följningar flyttar från AsyncStorage till Supabase. För användaren ska ingenting se annorlunda ut.

**Fas:** 0.5, steg C (del 1 av 3). 89 = inloggning med Apple och e-post. 90 = radera konto och logga ut. Besluten står i `docs/fas05-datamodell.md`, "Del 2 — Inloggning".

**Daniel gör före:** Supabase Dashboard → Authentication → Sign In / Providers: slå på **Allow anonymous sign-ins**. (Manual linking behövs först i 89.)

---

## Läs först

- `docs/fas05-datamodell.md`: Del 2 (beslut 1, 3, 4, 6 och 9) och "Samlingar, sparat och följningar"
- `supabase/migrations/` (särskilt `_social.sql` och `_rls.sql`), `lib/supabase.ts`, `lib/db/` (inklusive `dummy.ts` och `map.ts`)
- `context/SavedProductsContext.tsx`, `UserCollectionsContext.tsx`, `FollowedCollectionsContext.tsx`, `FollowedPeopleContext.tsx`
- `supabase/functions/claude-proxy/`
- Skills: `supabase:supabase`, `supabase:supabase-postgres-best-practices`, `expo:expo-data-fetching`

## Inventera först (Plan Mode)

Rapportera innan du ändrar något:
1. Vilka AsyncStorage-nycklar som innehåller användardata, vad de innehåller och vilka skärmar som läser dem. **Arkivet (`ArchiveContext`), notiser och temaval rörs inte.**
2. Hur följningar lagras i dag (nycklar per typ: varumärke/butik, samling, område, person) och hur de översätts till `follows.target_type` + uuid.
3. Vilka slugs som är förvalt följda i dag och var det styrs.
4. Om `supabase.auth.linkIdentity` i installerad `@supabase/supabase-js` (2.120.0) tar emot en id-token (`token`-parametern). Svara bara ja/nej med typdefinitionen. Det används i 89.
5. Förslag på migrationer, hur kontexterna byggs om och hur importen från AsyncStorage görs. Vänta på godkännande innan du bygger.

---

## Gör

### 1. Migrationer
- **Profil skapas automatiskt** när en användare skapas i `auth.users` (trigger i `private`). `profiles.name` får vara tomt för anonyma konton. Gör kolumnen nullable eller sätt ett tomt standardvärde, och välj det som stör minst.
- **Förvalt följda:** kolumnen `default_followed boolean not null default false` på de tabeller som behövs (minst `collections`), satt för samma mål som är förvalt följda i dag. En trigger lägger in följningarna när profilen skapas. Uppdatera seed så att flaggan sätts.
- **Proxyns tak:** en tabell (i `private` eller med RLS utan åtkomst för klienten) som räknar anrop per användare och dygn.
- Alla migrationer som filer i `supabase/migrations/`, och `npm run db:verify` utökas med kontroller för triggrarna och RLS-regeln ovan.

### 2. Anonym session vid start
- Saknas session när appen startar: `supabase.auth.signInAnonymously()`. Katalogen ska inte vänta på det, eftersom den kan läsas utan konto.
- Användardata hämtas först när en session finns. Utan nät vid första start: försök igen när nätet kommer tillbaka, utan att appen kraschar.
- En liten hook, till exempel `useSession()`, som ger användar-id och `isAnonymous`. Den används också i 89.

### 3. Kontexterna mot Supabase
- `SavedProductsContext`, `UserCollectionsContext`, `FollowedCollectionsContext` och `FollowedPeopleContext` behåller **samma API mot komponenterna**. Bara lagringen byts: läsning med TanStack Query, skrivning med optimistisk uppdatering. Vid fel rullas ändringen tillbaka och den snackbar som redan finns visas.
- Egna samlingar och önskelistor blir rader i `collections` (`owner_user_id`) och `collection_items` (med `position`). Typen, Privat/Publik och regeln att önskelistor alltid är privata följer schemat.
- Rutterna fungerar som i dag: egna samlingar öppnas via sin slug.
- **Senast öppnade samling** (`lastOpenedCollection`, används av "Fortsätt där du var") får ligga kvar lokalt, eftersom den hör till enheten.
- Gör ett eget hjälplager i `lib/db/` (till exempel `userData.ts`), så att kontexterna inte pratar med Supabase direkt.

### 4. Engångsimport från AsyncStorage
- Första gången en session finns och flaggan `@kroona/migratedToSupabase.v1` saknas: läs de gamla nycklarna, skriv in sparade produkter, egna listor (med innehåll i samma ordning) och följningar i det anonyma kontot, sätt flaggan och ta sedan bort de gamla nycklarna.
- Följningar som redan finns via förvalt följda ger inga dubbletter (`on conflict do nothing`).
- Slugs som inte längre finns hoppas över tyst.
- Om importen misslyckas halvvägs: sätt inte flaggan och ta inte bort nycklarna. Nästa start försöker igen och ger inga dubbletter.

### 5. AI-proxyn
- `claude-proxy` kräver en **användar-JWT** (anonym eller permanent) och läser användar-id ur den. Ett anrop med bara den publika nyckeln avvisas.
- Tak: **100 anrop per användare och dygn** (en konstant som är lätt att ändra). Över taket: status 429 och ett kort felmeddelande som dialogen visar med befintliga tokens och komponenter. Formuleringen ska gå att byta senare.
- Deploya funktionen och skriv kommandot i rapporten.

### 6. Städning och dokument
- `lib/db/dummy.ts`: listan över förvalt följda tas bort. Följarsiffrorna ligger kvar som dummy.
- `docs/plan.md`: steg C får "Del 1 klar (brief 88)" med datum. Ta bort raden om proxyn i Teknisk skuld, eller ändra den om något är kvar.
- `docs/fas05-datamodell.md`: lägg till i "Tillägg vid bygget" det som avviker från modellen (till exempel `default_followed` och tabellen för proxyns tak).

---

## Gör INTE

- Bygga inloggningsskärmar, Apple, e-post eller koppling av konton (89).
- Bygga radera konto eller logga ut (90).
- Ändra Profil, som visar dummyanvändaren tills 89.
- Hindra anonyma konton från att göra något publikt. Regeln kommer i 89 tillsammans med inloggningen, så att Publik fortsätter fungera tills dess.
- Röra arkivet, notiser eller temaval.
- Ändra layout, design eller beteende.
- Räkna riktiga följarsiffror.

## Klart när

- [ ] `tsc --noEmit` utan fel, och Metro startar utan nya varningar.
- [ ] `npm run db:verify` visar bara ✅, inklusive de nya kontrollerna.
- [ ] Ny installation (rensad Expo Go-data): ett anonymt konto och en profil syns i Supabase Studio, med följningar för de förvalt följda.
- [ ] Det som var sparat, egna listor och följningar före uppdateringen finns kvar i appen och syns som rader i Studio. De gamla AsyncStorage-nycklarna är borta.
- [ ] Spara, ta bort, skapa lista, döpa om, Privat/Publik, ta bort lista och följa/sluta följa fungerar och syns i Studio.
- [ ] Dialogen fungerar. Anrop utan användar-JWT avvisas, och taket ger 429 (testa med tillfälligt lågt tak).
- [ ] Flygplansläge: appen kraschar inte. En ändring som misslyckas rullas tillbaka med snackbar.
- [ ] Committat och pushat, en commit per del som klarat `tsc`.

## Rapportera

1. Vad som byggdes, del för del.
2. **Dina egna beslut** i en lista (`name` nullable eller standardvärde, var taket räknas, hur importen gör vid fel, hur optimistiska uppdateringar och fel hanteras).
3. Svaret på inventeringens punkt 4 (`linkIdentity` med id-token).
4. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
