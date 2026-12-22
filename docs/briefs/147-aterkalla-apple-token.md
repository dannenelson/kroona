# Brief 147: återkalla Apple-kopplingen när kontot raderas

*Från Claude (tråden steg F), 2026-12-22. Fas 0.5, steg F, del 3. Krav i App Store 5.1.1(v). Beslut 7 i `docs/fas05-datamodell.md` Del 2.*

**Mål:** när någon som loggat in med Apple raderar sitt konto försvinner Kroona också ur personens lista över appar hos Apple.

**Läs först:** `lib/auth.ts` (`signInWithApple`, `finish`, `deleteAccount`), `supabase/functions/delete-account/index.ts`, `supabase/functions/merge-guest/index.ts`, `supabase/migrations/20261202075507_ai_usage.sql` (mönstret privat tabell + funktion för service role), `components/profile/DeleteAccountPage.tsx`. Apples dokument: TN3194, "Token revocation" och "Generate and validate tokens". Skills: supabase, supabase-postgres-best-practices.

**Så fungerar det hos Apple:** inloggningen ger en `authorizationCode` som gäller i några minuter och bara en gång. Den växlas på servern mot en `refresh_token`. Den sparas, och används vid raderingen för att återkalla kopplingen.

## Gör

### 1. Migration (skriv, kör inte)
- `private.apple_tokens`: `user_id` (primärnyckel, `auth.users`, `on delete cascade`), `refresh_token`, `created_at`, `updated_at`. RLS på utan regler, inga rättigheter för `public`, `anon` och `authenticated`.
- Två funktioner, `security definer`, `search_path = ''`, bara för `service_role`: spara (skriver över den gamla) och hämta. Ingen klient ska kunna läsa eller skriva en token på något sätt.

### 2. Gemensam Apple-kod
En fil i `supabase/functions/_shared/` med:
- **Klienthemligheten:** en kort JWT (ES256, högst några minuter) som skapas per anrop ur secrets. Skriv den aldrig till fil eller logg.
- **Växla** koden mot en `refresh_token` (`/auth/token`) och **återkalla** den (`/auth/revoke`, `token_type_hint=refresh_token`), med tidsgräns på anropen.
- **Secrets:** `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (innehållet i .p8-filen; klara både riktiga radbrytningar och `\n`). `client_id` är `com.kroona.app`.

### 3. Edge Function `apple-token`
- POST med `authorization_code`. Användaren läses ur JWT:n med `auth.getUser`, aldrig ur anropet. Gäster nekas.
- Kontrollera att `sub` i Apples svar är samma som användarens Apple-identitet i Supabase. Annars sparas inget.
- Koden, token och Apples svar loggas aldrig, bara felkoden.
- Lägg in den i `supabase/config.toml` som de andra.

### 4. Appen
- Efter `finish()` i `signInWithApple`: skicka `credential.authorizationCode` till `apple-token`. Det måste ske efter en eventuell ihopslagning, så att token hamnar på rätt konto.
- **Inloggningen får aldrig vänta på det eller misslyckas av det.** Prova en gång till vid nätverksfel, ge sedan upp tyst.
- I Expo Go hör koden till Expos app-id och går inte att växla. Det ska bara ge ett tyst nej.

### 5. `delete-account`
1. Läs användarens token och om kontot har en Apple-identitet, **innan** något raderas.
2. Radera användaren som i dag. Misslyckas det: samma fel som i dag, och inget återkallas.
3. Återkalla sedan hos Apple med den token som lästes i 1. Prova två gånger. **Ett fel hos Apple stoppar aldrig raderingen.**
4. Svaret får `apple`: `revoked`, `not_revoked` eller `none` (inget Apple-konto). Städningen av bilder är oförändrad.

### 6. Texten när Apple inte gick att nå, eller token saknas
Gäller även konton som skapades före den här briefen. Vid `not_revoked` visas efter raderingen, i systemets dialogruta med knappen OK:
- Rubrik: "Ditt konto är raderat"
- Text: "Ta också bort Kroona hos Apple: öppna Inställningar på telefonen, tryck på ditt namn och välj Logga in med Apple."

Annars snackbaren som i dag.

### 7. Skydd mot läckor
- Lägg `*.p8` i `.gitignore`. Filen ska aldrig ligga i repot.

### 8. `db:verify` och docs
- `db:verify`: `anon` och `authenticated` når varken tabellen eller funktionerna, raden försvinner med användaren, `apple-token` nekar anrop utan användare och gäster, och en påhittad kod ger ett kontrollerat fel utan att något sparas. Hoppa över med en varning före migrationen och deployen.
- `fas05-datamodell.md`: Del 2 punkt 7 och en rad i Tillägg vid bygget. `plan.md`: 147.

## Gör inte
- Apples serveraviseringar och kontroll av återkallad inloggning vid start. Skriv upp dem som fynd om du ser ett behov.
- Inga byggen, inget till Apple och ingen OTA. Kräver något inbyggd kod: stanna och säg till.
- Be aldrig Daniel klistra in nyckeln i chatten, och läs inte .p8-filen.

## Klart när
- [ ] `npx tsc --noEmit`, Metro, `npm run check:no-expo` och `npx expo-doctor` är gröna.
- [ ] Klienthemligheten är provad med en egen testnyckel (P-256): rätt header, rätt fält, och signaturen går att verifiera.
- [ ] `git diff` visar inga ändringar i `app.json` eller `package.json`.
- [ ] Sökning efter `authorization_code`, `refresh_token` och `APPLE_PRIVATE_KEY` visar att inget av dem loggas.

## Rapport och commit
`docs/briefs/147-rapport.md`: vad som gjordes, **egna beslut**, fynd, Daniels kommandon (ett per rad, i rätt ordning: migration, secrets, deploy av `apple-token` och `delete-account`, `db:verify`) och teststeg. Nyckeln ska läsas direkt från filen i kommandot, så att den aldrig skrivs ut. Committa och pusha när allt är grönt, med den här briefen.

## Teststeg (utvecklingsversionen, efter deployen)
Använd ett konto du kan radera.
1. Logga ut och in igen med Apple. Raden finns i `private.apple_tokens` (Studio, bara `user_id` och tid behöver visas).
2. Inställningar › ditt namn › Logga in med Apple på telefonen: Kroona finns i listan.
3. Radera kontot i appen. Snackbaren "Ditt konto är raderat" visas.
4. Kroona är borta ur listan hos Apple. Det kan ta någon minut.
5. Fortsätt med Apple igen: Apple frågar på nytt om namn och e-post, och du får ett nytt konto.
6. E-postkonto: radering fungerar som förut, utan text om Apple.
