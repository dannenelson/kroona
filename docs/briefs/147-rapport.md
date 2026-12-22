# Rapport brief 147: återkalla Apple-kopplingen när kontot raderas

*2026-12-22. Migrationen är skriven men inte körd, och inget är deployat. Inga byggen. `app.json` och `package.json` är oförändrade. .p8-filen är inte läst.*

## Daniels kommandon (i den här ordningen)
Byt `<KEY_ID>` mot nyckelns id (står i filnamnet `AuthKey_<KEY_ID>.p8` och under Keys i Apple Developer) och sökvägen mot var filen ligger. Nyckeln läses direkt ur filen i kommandot, så den skrivs aldrig ut eller hamnar i shellens historik.
```
npx supabase db push --remote --yes
npx supabase secrets set APPLE_TEAM_ID=272BUUKTNN APPLE_KEY_ID=<KEY_ID>
npx supabase secrets set APPLE_PRIVATE_KEY="$(cat ~/sökväg/till/AuthKey_<KEY_ID>.p8)"
npx supabase functions deploy apple-token
npx supabase functions deploy delete-account
npm run db:verify
```
- Nyckeln ska vara den som har **Sign in with Apple** påslaget för app-id:t `com.kroona.app`.
- Den nya Apple-delen i db:verify är grön bara när Apple svarar `invalid_grant` på en påhittad kod. Svarar Apple `invalid_client` blir db:verify röd med meddelandet att Key ID, Team ID eller nyckeln är fel.

## Vad som gjordes

### 1. Migration `20261222180000_apple_tokens.sql`
- **Tabellen `private.apple_tokens`:**
  - `user_id` är primärnyckel mot `auth.users`, med `on delete cascade`.
  - Övriga kolumner: `refresh_token`, `created_at` och `updated_at`.
  - RLS är på utan regler, och `public`, `anon` och `authenticated` har inga rättigheter.
- **Funktionerna `public.save_apple_token(p_user, p_token)` och `public.get_apple_token(p_user)`:**
  - `save_apple_token` gör en upsert och skriver över den gamla token.
  - Båda är `security definer` med `search_path = ''`.
  - `execute` är borttaget för `public`, `anon` och `authenticated` och givet bara till `service_role`. Samma mönster som `consume_ai_call`.

### 2. `supabase/functions/_shared/apple.ts`
- **`appleClientSecret`:** en JWT med ES256 och header `{ alg, kid, typ }`. Fälten är `iss` (team), `iat`, `exp` (+5 minuter), `aud` (`https://appleid.apple.com`) och `sub` (`com.kroona.app`).
  - Den skapas per anrop med Web Crypto (PKCS#8, P-256, signaturen som r || s) och skrivs aldrig till fil eller logg.
  - Nyckeln fungerar med riktiga radbrytningar och med `\n`.
- **`exchangeCode`** (`/auth/token`) och **`revokeToken`** (`/auth/revoke`, `token_type_hint=refresh_token`) har en tidsgräns på 8 sekunder.
  - Fel blir en kort kod: Apples egen (`invalid_grant`, `invalid_client`, `invalid_request` och så vidare), annars `apple_error`. Egna koder är `timeout`, `network`, `bad_response` och `invalid_key`.
  - Ingenting annat från Apples svar lämnar filen.
- **`readAppleConfig`** läser `APPLE_TEAM_ID`, `APPLE_KEY_ID` och `APPLE_PRIVATE_KEY`.
- **`appleSubOf`** ger kontots Apple-`sub` ur `identities`.

### 3. Edge Function `apple-token` (finns i `config.toml` med `verify_jwt = true`)
- POST `{ authorization_code }`.
- Användaren läses med `auth.getUser`. Utan användare blir svaret 401, och en gäst får 403.
- Ett konto utan Apple-identitet får 400 `no_apple_identity`. Saknas secrets blir svaret 500 `not_configured`.
- Ett fel från Apple ger 502 `{ error: <kod> }`, till exempel `invalid_grant` eller `invalid_client`. Svaret innehåller bara felkoden.
- Token sparas bara om `sub` i Apples `id_token` är kontots Apple-identitet och `aud` är `com.kroona.app`. Annars blir svaret 409 `identity_mismatch`.
- Loggarna innehåller bara felkoder.

### 4. Appen (`lib/auth.ts`)
- Efter `finish()` i `signInWithApple` läses JWT:n direkt med `getSession()`, innan anropet startar. Sedan körs `void saveAppleToken(code, jwt)`.
- Den sparade JWT:n används vid båda försöken, alltså efter en eventuell ihopslagning och med rätt konto även om någon loggar ut snabbt.
- Inloggningen väntar inte. Vid nätverksfel provas en gång till, sedan händer inget mer.
- Svarar servern (även med ett fel) provas inte igen, eftersom koden bara gäller en gång. I Expo Go svarar Apple nej, och det blir tyst. I `__DEV__` loggas bara status och felkod.

### 5. `delete-account`
1. Funktionen läser Apple-identiteten och token, innan något raderas.
2. Den raderar användaren som förut. Går det inte blir svaret samma fel som förut, och inget återkallas.
3. Bilderna städas som förut.
4. Den återkallar med två försök.
5. Svaret blir `{ deleted: true, apple: 'revoked' | 'not_revoked' | 'none' }`. Saknas token eller secrets blir det `not_revoked`. Ett fel hos Apple stoppar aldrig raderingen.
- `deleteAccount()` returnerar värdet. Vid `not_revoked` visar `DeleteAccountPage` systemets dialogruta med rubriken "Ditt konto är raderat", texten från briefen och knappen OK. Annars visas snackbaren som förut.

### 6. `.gitignore`
`*.p8`.

### 7. Test
- **`scripts/verify-apple-secret.ts`** (körs av db:verify, eller för sig med `npx tsx scripts/verify-apple-secret.ts`): 11 av 11 gröna, med en egen P-256-nyckel som skapas i testet.
  - Klienthemligheten: header, fält, och att signaturen går att verifiera med den publika nyckeln men inte med en annan nyckel. Nyckeln med `\n` fungerar, och en ogiltig nyckel ger fel.
  - `appleSubOf`.
  - Med en låtsad `fetch`, utan anrop till Apple:
    - `invalid_grant`, `invalid_client` och annat (`apple_error`) skiljs åt. `error_description` följer inte med.
    - Ett lyckat svar läses rätt, och en saknad token ger `bad_response`.
    - En oläsbar nyckel ger `invalid_key`.
    - Vid återkallelse: 200 betyder återkallad, ett fel ger felkoden och nätverksfel ger `network`.
- **db:verify** (ny del "Apple-token"). Före migrationen hoppas delen över med en varning, och samma sak gäller före deployen. Efter migrationen och deployen kontrollerar den:
  - att `anon` och `authenticated` inte har rättigheter på tabellen eller funktionerna, och att anrop via API:t nekas, både som anon och som inloggad
  - att service role sparar, skriver över och läser, och att raden försvinner när användaren raderas
  - att `apple-token` nekar anrop utan användare (401) och gäster (403)
  - att ett testkonto med en påhittad Apple-identitet och en påhittad kod ger `invalid_grant`, att svaret bara har fältet `error` och att inget sparas
    - Testkontots sub är `kroona-verify-not-an-apple-sub-<slump>`, som inte kan vara riktigt. Apples har formen `000000.<32 hex>.0000`.
    - `invalid_client` ger rött med meddelandet ovan. `not_configured` ger en varning om att secrets saknas.
  - att `delete-account` på samma konto, som har en Apple-identitet men ingen token, svarar `not_revoked`
    - Konton utan Apple svarar `none`, vilket kontrolleras i den befintliga raderingsdelen när den nya `delete-account` är deployad.
  - Testkontona tas alltid bort i `finally`.
- **Övriga kontroller:**
  - `tsc --noEmit` och Metro är OK.
  - `check:no-expo` är OK.
  - `expo-doctor` ger 20/20.
  - `deno check` av `apple-token` och `delete-account` är OK (Deno kördes via `npx deno`).
  - `npm run db:verify` gav exit 0 med 347 ✅. Apple-delen visade varningen om migrationen.
  - Kolumnerna i `auth.identities` som testet skriver i är kontrollerade mot databasen.
- **Sökning efter loggning:** `authorization_code`, `refresh_token`, `refreshToken`, `APPLE_PRIVATE_KEY`, `privateKey` och `authorizationCode` förekommer bara i anrop och typer, aldrig i `console.*`. Alla `console`-rader i de berörda filerna loggar bara felkoder eller status.

## Egna beslut
- **Klienthemligheten gäller i 5 minuter** och skapas per anrop, i stället för att sparas.
- **Kontrollen av kontots Apple-identitet görs före anropet till Apple.** Konton utan Apple får `no_apple_identity` utan något anrop. Därför ger db:verify testkontot en påhittad Apple-identitet direkt i `auth.identities` (via pg).
- **`aud` i Apples `id_token` kontrolleras** utöver `sub`.
- **HTTP-status för Apples fel är 502** och för fel konto 409. Appen läser bara `ok`.
- **Svarar servern provar appen inte igen.** Koden går inte att använda två gånger, så bara nätverksfel (inget svar) provas en gång till.
- **`not_revoked` även när secrets saknas eller token inte gick att läsa,** så att användaren alltid får veta att ta bort Kroona hos Apple själv.
- **Återkallelsen görs efter städningen av bilderna,** som ligger kvar på samma plats som förut.
- **Felkoderna vitlistas:** bara kända koder från Apple skickas vidare, allt annat blir `apple_error`.
- **Svar på engelska:** felkoderna i svaren från funktionen (`unauthorized`, `guest`, `invalid_body` …) är korta koder, inte texter, som i de andra funktionerna.

## Fynd
- **Schemat `private` ger `usage` till `anon` och `authenticated`.** Det är inget hål här, eftersom tabellen saknar rättigheter, RLS är på och `private` inte exponeras via API:t. Men nya tabeller i `private` skyddas bara av sina egna `revoke`. Jag har inte ändrat något.
- **Apples serveraviseringar** (när någon tar bort Kroona hos Apple eller byter e-postvidarebefordran) och kontroll av återkallad inloggning vid start byggs inte. Ett behov finns: tar någon bort Kroona hos Apple ligger en ogiltig token kvar tills kontot raderas. Återkallelsen svarar då ändå 200, så det skadar inte raderingen.
- **Token sparas inte för konton som loggade in med Apple före brief 147,** förrän de loggar in igen. De får dialogrutan om de raderar kontot innan dess.
- **I Expo Go går koden inte att växla,** så hela flödet kan bara provas i utvecklingsversionen.

## Teststeg (utvecklingsversionen, efter kommandona ovan)
Använd ett konto du kan radera.
1. Logga ut och in igen med Apple. I Studio finns en rad i `private.apple_tokens` med ditt `user_id` och en tid.
2. På telefonen: Inställningar › ditt namn › Logga in med Apple. Kroona finns i listan.
3. Radera kontot i appen. Snackbaren "Ditt konto är raderat" visas.
4. Kroona är borta ur listan hos Apple. Det kan ta någon minut.
5. Fortsätt med Apple igen. Apple frågar på nytt om namn och e-post, och du får ett nytt konto.
6. E-postkonto: radering fungerar som förut, utan text om Apple.
7. Dialogrutan: logga in med Apple i Expo Go (där sparas ingen token) och radera kontot. Dialogrutan "Ditt konto är raderat" med texten om Apple och knappen OK visas.
