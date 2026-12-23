# Brief 149: pausa ett konto, och länkarna till policyerna

*Från Claude (tråden steg F), 2026-12-23. Fas 0.5, före release. Krav i App Store 1.2 (stänga ute användare som missbrukar tjänsten) och 5.1.1(i) (integritetspolicyn lätt att nå i appen). Beslut Daniel 2026-12-23: en enkel paus nu, varningar och permanent avstängning väntar (idébanken).*

**Mål:** Kroona-admin kan pausa ett konto i portalen och häva pausen, och appens användarmeny har länkar till integritetspolicyn, villkoren och riktlinjerna.

**Läs först:** migrationerna `20261222120000_follow_requests`, `20261222130000_profile_view_fix`, `20261222150000_moderation` och `20261222170000_moderation_images`, `supabase/migrations/20261218100000_shared_wishlists.sql`, `portal/src/pages/Reports.tsx`, `lib/moderationErrors.ts`, `lib/guidelinesConfig.ts`, `components/profile/ProfileHome.tsx`. Skills: supabase, supabase-postgres-best-practices.

## Del 1: pausa ett konto

### 1. Så fungerar en paus
| | Under pausen |
|---|---|
| **Andra ser** | Profilen som om den inte finns. Användarens publika samlingar syns inte. Delningslänkar till hens önskelistor svarar som en ogiltig länk, i appen och på webben. |
| **De som redan har en delad önskelista** | Behåller den och sina reservationer. De ska inte drabbas. |
| **Personen kan inte** | Göra något publikt, ändra namn, användarnamn, bio, kanaler eller bilder, följa eller be om att följa personer, godkänna följare, dela en önskelista eller skapa ny länk, gå med i andras listor eller reservera. |
| **Personen kan** | Logga in, bläddra, söka, spara, ha privata listor, ångra egna reservationer, logga ut, kontakta oss och radera kontot. |

Inget raderas och ingen inställning ändras. När pausen hävs är allt som förut, även följare.

### 2. Databasen (ny migration, kör inte)
- `private.account_pauses`: användare, när, av vem, en kort intern anteckning (valfri, högst 500 tecken), när den hävdes och av vem. Högst en aktiv per användare. Raderna ligger kvar som historik tills kontot raderas. Ingen klient läser tabellen.
- **En gemensam kontroll** (`private.is_paused(user)`), som används av policyerna, triggrarna och funktionerna. Spärren ligger i databasen, inte bara i appen.
- Nekade ändringar ger felet `account_paused` (42501). Funktioner som svarar med en status (`follow_person`, `wishlist_join` m.fl.) följer sitt vanliga mönster, men personen själv ska få veta att det beror på pausen.
- **Skriv om befintliga funktioner försiktigt:** utgå från den senaste versionen av varje funktion och jämför rad för rad, som i brief 145.
- Portalens funktioner, bara Kroona-admin: pausa, häva och lista pausade konton. En admin kan inte pausa sig själv eller en annan admin.
- När ett konto pausas från en rapport markeras rapportens öppna rapporter som åtgärdade.
- **Notiser till personen:** `account_paused` och `account_resumed`.
- Personen läser bara sitt eget läge (pausad ja/nej och sedan när), aldrig anteckningen eller vem som pausade.
- Påhittade personer går också att pausa.

### 3. Portalen
- **På en rapport om en profil:** knappen **Pausa kontot**, med bekräftelsen "Pausa kontot? Profilen och samlingarna döljs för andra och personen kan inte publicera. Personen får en notis." och ett valfritt fält för anteckningen. Pausat: **Häv pausen**.
- **På en rapport om en samling:** samma knapp för ägaren.
- **Ny flik i Rapporter, Pausade:** namn, @handle, sedan när, av vem, anteckningen och Häv pausen.
- Uppdatera kommentaren överst i `Reports.tsx`, som säger att avstängning inte finns.

### 4. Appen
- **Rad överst i profilpanelen, under överdelen,** när kontot är pausat (`warning`, `label`, `textSecondary`): "Ditt konto är pausat. Andra ser inte din profil eller dina samlingar." Under den två länkar: **Riktlinjer** och **Kontakta oss** (mejlappen).
- **Notiserna:** "Kroona har pausat ditt konto eftersom riktlinjerna inte följdes." och "Ditt konto är inte längre pausat."
- **När något stoppas:** "Ditt konto är pausat." på samma ställen som texterna för ordfiltret och riktlinjerna, med länken Kontakta oss där det finns plats för en åtgärd. Aldrig nätverksfelet.
- Läget läses om när appen blir aktiv.

## Del 2: länkarna i användarmenyn

### 5. Längst ner i profilpanelen
- En rad ovanför versionen: **Integritet · Villkor · Riktlinjer** (`caption`, `textSecondary`, centrerad, " · " emellan). Varje länk är en egen knapp med träffyta 44 och öppnas i appens webbläsare, som Riktlinjer i Hjälp. Syns för både gäster och konton.
- **Adresserna på ett ställe,** utan beroenden till Expo (som `guidelinesConfig.ts`):
  - Integritet: `https://kroona.com/integritet/` (finns, men gäller bara sajten än)
  - Villkor: `https://kroona.com/villkor/` (**finns inte än**)
  - Riktlinjer: `GUIDELINES_URL` (**finns inte än**)
- Riktlinjer ligger kvar i Hjälp.
- Texterna och sidorna skrivs separat. Skriv dem inte här.

## 6. `db:verify` och docs
- `db:verify`: en paus döljer profil och samlingar för andra men inte för ägaren, länken svarar ogiltig, befintliga mottagare har kvar listan, varje sak i "kan inte" nekas, varje sak i "kan" fungerar, vanliga användare når inte funktionerna, en admin kan inte pausas, och allt är som förut när pausen hävts. Hoppa över med en varning före migrationen.
- `fas05-datamodell.md`, `wireframes.md` §9, `designsystem.md` §32, `foretagsportal-ia.md` och `plan.md` (App Store 1.2 avbockad, länkarna, och att sidorna för villkor och riktlinjer saknas).

## Gör inte
- Varningar, automatiska steg, permanent avstängning, eller spärr mot att skapa ett nytt konto.
- Mejl vid nya rapporter, samtycke för AI-dialogen och "Delning kommer senare". De får egna briefer.
- Inga byggen, ingen OTA, inga ändringar i `app.json` eller `package.json`.

## Klart när
- [ ] `npx tsc --noEmit`, Metro, `npm run check:no-expo`, portalens bygge och `npm run db:verify` är gröna (nya delen hoppas över före migrationen).
- [ ] En tabell i rapporten: varje funktion, policy och trigger som ändrats, och vad som ändrades.
- [ ] Del 1 och del 2 är egna commits.

## Rapport och commit
`docs/briefs/149-rapport.md`: vad som gjordes, **egna beslut**, fynd, Daniels kommandon (ett per rad) och teststeg för telefonen och portalen. Committa och pusha när allt är grönt, med den här briefen och ändringen i `docs/plan.md` som redan ligger ocommittad.
