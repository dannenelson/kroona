# Brief 89 — Inloggning med Apple och e-post

**Mål:** Ett anonymt konto kan bli ett riktigt konto med Sign in with Apple eller e-post med engångskod, utan att något av det sparade försvinner. Loggar man in på ett konto som redan finns slås gästens data ihop med det. Bara riktiga konton kan göra något publikt.

**Fas:** 0.5, steg C (del 2 av 3). Bygger på 88. 90 = radera konto och logga ut. Besluten står i `docs/fas05-datamodell.md`, "Del 2 — Inloggning" (beslut 1–5).

**Daniel gör före** (Supabase Dashboard → Authentication):
1. **Manual linking:** slå på (Sign In / Providers → "Allow manual linking").
2. **Apple:** slå på providern. Under Client IDs: `host.exp.Exponent` (Expo Go). Inget secret behövs för native-inloggning.
3. **SMTP:** koppla en egen SMTP-tjänst (Emails → SMTP Settings) med avsändare på kroona.com, och se till att mallen för inloggning (Magic Link) visar koden med `{{ .Token }}`. Utan egen SMTP går bara 2 mejl i timmen och mallen kan inte ändras.

---

## Läs först

- `docs/fas05-datamodell.md`: Del 2, och rapporten från 88
- `lib/session.ts`, `lib/db/userData.ts`, `lib/db/importLocal.ts`, `supabase/migrations/` (särskilt RLS och `handle_new_user`)
- Profil (`app/me.tsx` eller motsvarande), Sparat, Samlingsdetalj, redigera samling (där Privat/Publik väljs), komponenten `Sheet`
- `docs/design.md` och `docs/designsystem.md` (tokens, sheet-mönster, ton)
- Skills: `supabase:supabase`, `supabase:supabase-postgres-best-practices`, `expo:expo-native-ui`, `design-skills:ux-writing`
- Supabase-dokumentationen för Apple (React Native), identity linking och anonyma konton. Läs den aktuella versionen, utgå inte från minnet.

## Inventera först (Plan Mode)

Rapportera innan du ändrar något:
1. Var Privat/Publik sätts i appen (skapa, redigera) och var den egna profilen visas.
2. Vad Supabase returnerar när `linkIdentity` (Apple-token) eller `updateUser({ email })` görs för en identitet eller e-post som redan hör till ett annat konto (felkod). Läs dokumentationen eller källkoden. Testa inte mot riktiga konton.
3. Förslag på flöde, filer, migrationer och den nya Edge Function. Visa texterna i gränssnittet som en lista. Vänta på godkännande innan du bygger.

---

## Gör

### 1. Databas
- **Bara riktiga konton kan göra något publikt:** RLS hindrar att `collections.visibility = 'public'` och `profiles.is_public = true` sätts när `(auth.jwt()->>'is_anonymous')::boolean` är sant.
- **Handle:** en funktion som genererar ett unikt handle från namnet (gemener, a–z och 0–9, siffror vid krock). Det sätts när kontot blir permanent och byggs aldrig på en Apple relay-adress (`privaterelay.appleid.com`).
- **Ihopslagning:** Edge Function `merge-guest`. Den tar emot gästens access token i body och den inloggade användarens JWT i Authorization och verifierar **båda** med `getUser`. Gästen måste vara anonym. Med service role flyttas gästens sparade produkter och följningar (utan dubbletter) och gästens listor med innehåll (namnkrock får suffixet " 2"). Sedan tas gästen bort med `auth.admin.deleteUser`. Funktionen tar aldrig emot ett användar-id som vanlig parameter.
- `npm run db:verify`: kontroller för RLS-regeln och för `merge-guest` (ett anonymt testkonto slås ihop med ett permanent testkonto). Facit för användare avgränsas till seedens e-postdomän (fynd 9 i rapporten från 88).

### 2. Inloggningsarket
Ett ark (den befintliga `Sheet`) med:
- **Sign in with Apple** med Apples egen knapp (`expo-apple-authentication`, `AppleAuthenticationButton`, svart eller vit efter tema). Använd en nonce: den hashade till Apple, den råa till Supabase (`expo-crypto`).
- **E-post:** ett fält, sedan ett fält för koden. "Skicka ny kod" efter 60 sekunder. Kodens längd läses från svaret eller tillåter 6–8 siffror.
- En kort rad om varför: att det man sparat då finns kvar på alla ens enheter. Formuleringen ska gå att byta senare.
- Lugna fellägen med befintliga komponenter: fel kod, avbrutet av användaren (inget fel visas), inget nät.

### 3. Flödet
- **Apple, gäst → riktigt konto:** `linkIdentity({ provider: 'apple', token, nonce })`. Samma användar-id, inget flyttas.
- **E-post, gäst → riktigt konto:** `updateUser({ email })` och sedan `verifyOtp({ type: 'email_change' })`.
- **Identiteten eller e-posten hör redan till ett konto:** spara gästens access token, logga in på det befintliga kontot (`signInWithIdToken` eller `signInWithOtp` + `verifyOtp({ type: 'email' })`), anropa `merge-guest` och töm användarcachen så att allt hämtas om. Inga frågor till användaren.
- **Namnet:** från Apple första gången (`fullName`). Det skickas bara då och sparas i `profiles.name`. Annars delen före @. Gäller bara om namnet är tomt.
- `useSession()` ger rätt `isAnonymous` efter varje steg.

### 4. Var man loggar in
- **Profil:** överst en rad "Logga in" för gäster. För riktiga konton visas namn, handle och e-post i stället för dummyanvändaren. Resten av Profil är som i dag.
- **Mjuk fråga i Sparat:** efter första sparade produkten eller första egna listan, en stängbar rad överst i Sparat som öppnar arket. Stängs den visas den inte igen på den enheten.
- **Publik:** väljer en gäst Publik öppnas arket med en rad om att det krävs ett konto. Efter inloggningen sparas valet.
- **Första gången något görs publikt** av ett riktigt konto: bekräfta handle i ett litet ark ("Så här syns du", med det genererade handle ifyllt och möjligt att ändra). Visas en gång. Det sätter också `is_public` på profilen.

### 5. Städning och dokument
- Ta bort `defaultFollowed` ur `data/retailers.ts` och `data/areas.ts` (fynd från 88).
- `docs/fas05-datamodell.md`: statusraden överst får "Steg C del 1–2 byggt (88–89)". Lägg till i "Tillägg vid bygget" det som avviker från modellen.
- `docs/plan.md`: steg C får "Del 2 klar (brief 89)" med datum.

---

## Gör INTE

- Bygga radera konto, logga ut eller återkallelse av Apple-token (90). Apples `authorizationCode` sparas inte i 89. Konton som skapas före 90 saknar token, och det är okej i 0.5.
- Lägga till Google, lösenord eller inloggning med länk.
- Ändra hur det sparade, listorna eller följningarna fungerar.
- Kräva inloggning för något annat än Publik.
- Ändra Profils övriga innehåll, notiser eller inställningar.

## Klart när

- [ ] `tsc --noEmit` utan fel, Metro utan nya varningar, `npm run db:verify` bara ✅.
- [ ] En gäst som loggar in med e-post får samma användar-id. Det sparade finns kvar, och kontot är inte längre anonymt i Studio.
- [ ] En gäst som loggar in med en e-post som redan har ett konto: gästens sparade och listor finns i det kontot, och gästkontot är borta i Studio.
- [ ] En gäst kan inte göra en samling publik via API:t. I appen öppnar Publik inloggningsarket.
- [ ] Handle-arket visas första gången ett riktigt konto gör något publikt, och sedan inte igen.
- [ ] Apple testas av Daniel på telefonen (se Rapportera).
- [ ] Committat och pushat, en commit per del som klarat `tsc`.

## Rapportera

1. Vad som byggdes, del för del.
2. **Dina egna beslut** i en lista (texterna i arket, felkoderna för "finns redan", var den mjuka frågan sparas, hur handle genereras).
3. **Testlista för Daniel på telefonen:** Apple som ny gäst, Apple på ett konto som redan finns (från en andra enhet eller efter att Expo Go-datan rensats), avbruten Apple-inloggning, e-post med fel kod.
4. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
