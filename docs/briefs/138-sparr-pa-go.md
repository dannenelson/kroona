# Brief 138: spärr på klicken i `go`

*Från Claude (designtråden), 2026-12-21. Fynd brief 103 (`plan.md` › Teknisk skuld): `go` via GET har ingen spärr, så vem som helst med ett erbjudande-id kan skapa klickrader. Den spärren ska finnas innan delade önskelistor får en publik webbsida, där köplänkarna är `go` via GET (`wireframes.md` §11e). Fas 0.5, före lansering. Numreringen är ändrad: den här briefen är 138, webbsidan blir 139 och länken genom installation 140.*

**Mål:** ingen kan fylla klickloggen med falska eller dubbla klick, varken via GET eller POST. En riktig användare kommer alltid fram till butiken, även när en spärr slår till. Inga IP-adresser eller user agents sparas.

## Läs först
- `supabase/functions/go/index.ts` och `link.ts`.
- `supabase/migrations/20261204142551_clicks.sql` (klickloggen, inget IP och ingen user agent, `valid_until` 30 dagar).
- `fas05-datamodell.md` 1c (klicket är källan till sanning) och pg_cron i `20261204145131_conversions.sql`.
- `scripts/verify-*.ts` och hur `db:verify` kör dem.

## Gör

### 1. Nyckel per besökare, utan att spara IP
- **POST med inloggad eller anonym användare:** nyckeln är `user_id`.
- **POST utan användare och alla GET:** nyckeln är en HMAC-SHA256 av klientens IP med en hemlig nyckel och dagens datum (UTC). IP:t läses ur den header som Supabase Edge Functions sätter för klientens adress. Ta reda på vilken det är och skriv det i rapporten.
- Den hemliga nyckeln ligger i en Edge Function-secret, `GO_RATE_SECRET`. Saknas den ska `go` fortfarande fungera, men utan IP-nyckel: logga en varning och räkna då bara per erbjudande enligt punkt 3.
- Varken IP:t eller hashen hamnar i `clicks`. Hashen får bara finnas i spärrtabellen (punkt 4) och tas bort inom ett dygn.

### 2. Samma klick två gånger blir ett klick
Kommer samma nyckel till samma erbjudande igen inom 10 minuter, och det tidigare klicket fortfarande är giltigt, skapas ingen ny rad. Svaret får samma `click_id` och samma adress som förra gången. Det gäller både GET och POST. Ingen ändring syns för användaren.

### 3. Tak
- **Per nyckel:** högst 30 nya klick per 10 minuter, räknat över alla erbjudanden.
- **Per erbjudande, bara GET:** högst 120 nya klick per 10 minuter, oavsett nyckel. Det skyddar när IP-nyckeln saknas.
- **Över taket:** ingen ny rad. GET svarar ändå 302 till butikens vanliga adress, utan click_id. POST svarar med samma adress och `click_id: null`. Användaren kommer fram, men klicket räknas inte. Kontrollera att appen klarar `click_id: null`.
- Talen ska ligga på ett ställe (konstanter i `go` eller en rad i databasen) så att de går att ändra utan att leta.

### 4. Lagring och städning
- Spärrtabellen ligger i schemat `private`, till exempel `private.go_rate (key_hash, offer_id, click_id, created_at)`. RLS är på utan policyer, och den nås bara av `go` via en `security definer`-funktion. Ge inte service_role bredare rättigheter än funktionen kräver.
- Kontroll och registrering ska ske i en och samma funktion, så att två samtidiga anrop inte båda kommer under taket.
- pg_cron tar bort rader äldre än 24 timmar, en gång i timmen.

### 5. Förhandsvisningar och robotar
GET-anrop från förhandsvisningar och sökrobotar skapar inga klick. Det gäller till exempel när någon klistrar in en `go`-länk i Messenger, Slack eller iMessage.
- Känn igen dem på user agent, med en kort lista med kända mönster: `bot`, `crawler`, `spider`, `facebookexternalhit`, `Slackbot`, `Twitterbot`, `WhatsApp`, `TelegramBot`, `Discordbot`, `LinkedInBot`, `SkypeUriPreview`, `Applebot`, `Googlebot`, `bingbot`.
- Svara ändå 302 till butikens vanliga adress, utan click_id.
- Inget om user agent sparas.
- `HEAD` behandlas som en förhandsvisning: 302 utan klick.

### 6. Tester
Lägg till `scripts/verify-go-limits.ts` och kör den från `db:verify`. Den ska visa:
1. Två GET mot samma erbjudande från samma nyckel inom 10 minuter ger en rad och samma click_id.
2. 31 nya klick från samma nyckel: det 31:a ger 302 utan click_id och ingen rad.
3. En user agent som `facebookexternalhit/1.1` ger 302 och ingen rad. Det gäller även HEAD.
4. POST med samma användare två gånger ger samma click_id.
5. Spärrtabellen innehåller ingen IP-adress i klartext.
6. Ett vanligt köp i appen ger fortfarande ett klick med click_id, med samma flöde som i brief 103.

Testerna ska städa efter sig, både sina klick och sina rader i spärrtabellen.

## Gör inte
- Spara IP, user agent eller cookies i `clicks` eller någon annanstans än hashen i spärrtabellen.
- Blockera en användare från att komma till butiken. Över taket räknas klicket inte, men länken fungerar.
- Ändra konverteringar, Awin-flödet eller portalen.
- Bygga webbsidan (brief 139).

## Leverans
- Migrationen skrivs men körs inte. Daniel kör den själv, med ett kommando per rad i rapporten.
- `go` deployas inte. Skriv deploy-kommandot och kommandot för `GO_RATE_SECRET` i rapporten, med ett förslag på hur Daniel skapar ett slumpvärde, till exempel `openssl rand -hex 32`.
- Uppdatera `fas05-datamodell.md` 1c (spärren, nyckeln, städningen) och `plan.md` (markera fyndet från brief 103 som löst när Daniel har kört allt).
- tsc grönt, commit och push. Rapport i `docs/briefs/138-rapport.md`: vad som gjordes, beslut du tog själv, avvikelser, vad Daniel ska köra och i vilken ordning.
