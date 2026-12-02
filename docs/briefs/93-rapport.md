# Rapport brief 93: snackbaren med ikon, lika höjd och full innehållsbredd

Tre ändringar i `components/Snackbar.tsx`. `tsc --noEmit` är utan fel, och Metro visar inga nya varningar. Allt är committat och pushat.

## Vad som byggdes

1. **Ikon vid alla meddelanden**
   - Finns en miniatyr visas den som förut.
   - Annars visas en ikon på samma plats och i samma storlek: ruta 40, `radius.tile`, `surfaceRaised`, ikon 20 i `textPrimary`.
   - Sorten är en obligatorisk typ i API:t, `icon: SnackbarIcon`, så tsc fångar ett anrop som saknar den. Alla 22 anrop har fått sin sort.
2. **Minsta höjd:** samma som med miniatyr (40 + 2 × 10 + kanten). Ett meddelande med två rader text blir högre, till exempel felet.
3. **Bredd:** ut till innehållsmarginalen (`spacing.screenMargin` 16 på båda sidor). `snackbar.maxWidth` (350) är borttagen ur temat. Bredden blir:

   | iPhone | Skärmbredd | Snackbarens bredd |
   |---|---|---|
   | Liten (SE) | 375 | 343 |
   | iPhone 17 | 402 | 370 |
   | Stor (Pro Max) | 440 | 408 |

   - Bredden på liten och stor iPhone är framräknad. En ny simulator kräver ett tryck för att öppna Expo Go, så de syns inte i skärmdump.
   - Texten kortas som förut (namn med ellipsis, högst två rader), och åtgärden står längst till höger.
4. **Dokument:** `designsystem.md` §12 (snackbar-regeln från brief 61 och de nya reglerna) och snackbar-raden i `design.md`.
5. **Dev-sidan:** `?snackbar=<sort>&thumb=1` visar en sort, med eller utan miniatyr. Det behövs för granskning i simulatorn.

**Skärmdumpar (iPhone 17, ljust och mörkt tema):**
- "Du följer Filippa K" med ikon har samma höjd som med miniatyr.
- Felet har sin ikon i `danger`.
- Snackbaren når innehållsmarginalen.

## Ikonlistan (godkänd, med dina justeringar)

| `icon` | Ikon | Meddelanden |
|---|---|---|
| `saved` | `bookmark` (fylld) | lades till i sparade produkter eller i en samling |
| `removed` | `trash` | togs bort från sparade produkter eller ur en samling; samlingen togs bort |
| `created` | `folder-add` | samling eller önskelista skapades |
| `edited` | `edit` | heter nu …, ditt användarnamn är nu … |
| `private` | `lock` | samlingen eller profilen är nu privat |
| `public` | `user` (tills vidare) | samlingen eller profilen är nu publik |
| `follow` / `unfollow` | `user-check` / `user-add` | följer, eller följer inte längre, en person, samling eller ett område |
| `followCompany` / `unfollowCompany` | `company-check` / `company-add` | följer, eller följer inte längre, ett varumärke eller en butik (som Följ-knapparna i brief 67) |
| `share` | `share` | Delning kommer senare |
| `external` | `link-external` | Du skulle nu gå till … |
| `account` | `check` | Ditt konto är klart |
| `signedIn` | `log-in` | Du är inloggad |
| `signedOut` | `log-out` | Du är utloggad |
| `deleted` | `trash` | Ditt konto är raderat / Din data är raderad |
| `error` | `error` i `danger` | alla fel: sparades inte, radering eller växeln Publik profil misslyckades |

## Mina egna beslut

1. **Fyra typer för följningar** (`follow`, `unfollow`, `followCompany` och `unfollowCompany`) i stället för en parameter. `useFollowToggle` har fått `company: true` från Partnerdetalj, PartnerCard (företag), Sparat › Följer (varumärken) och produktmenyns Följ <märke>.
2. **Publik använder tills vidare `user`,** eftersom ikonsystemet saknar både ett öppet lås och en glob. Lägg en `lock-open.svg` eller `globe.svg` i `assets/svg/icons/` (registreras i `iconRegistry.ts`), så byter jag. Det är en rad i `SNACKBAR_ICONS`.
3. **Ikonen för Sparad är fylld,** som bokmärket när något är sparat. Övriga ikoner är linjeikoner.
4. **Ikonrutans yta är `surfaceRaised`,** samma ton som miniatyrens platshållare. Den syns svagt mot snackbarens glas, särskilt i mörkt tema.

## Fynd utanför uppgiften

- **Ikonrutan i mörkt tema** syns knappt mot glaset. Om den ska synas mer kan den få `pressed` i stället för `surfaceRaised`.
