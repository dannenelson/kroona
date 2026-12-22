# Brief 144a: riktiga profiler nås via användarnamnet

*Från Claude (designtråden), 2026-12-22. Förutsättning för följförfrågningar (144b) och blockera (145). I dag visar profilsidan och listorna med personer bara profiler med `slug`, alltså de påhittade personerna; riktiga användares profiler går inte att öppna för andra. Beslut Daniel 2026-12-22 (`spec-forslag.md` H3, `wireframes.md` §4). Fas 0.5.*

**Mål:** varje publik profil, påhittad eller riktig, öppnas på `/profile/<användarnamn>`. Användarnamn är minst 3 tecken, och vissa namn är reserverade.

## Läs först
- `app/profile/[id].tsx`, `lib/ownProfile.ts`, `lib/db/queries.ts` (`fetchPeople`, `fetchCollections`), `lib/db/wishlists.ts` (`useOwnerProfileSlug`), `lib/db/profile.ts` (handle-regler i appen).
- `supabase/migrations/20261202090734_permanent_accounts.sql` och `20261202105106_guest_limits_private_profiles.sql` (formatet `^[a-z0-9]{2,30}$`, `handle_available`, `handle_user_upgrade`).
- Alla ställen som navigerar till `/profile/[id]` (`grep -rn "/profile/\[id\]"`), och `product_slug_redirects` som mönster för vidarebefordran.

## Gör

### 1. Användarnamn: minst 3 tecken och reserverade namn (ny migration, kör den inte)
- Formatet blir `^[a-z0-9]{3,30}$` överallt: check på kolumnen, `handle_available` (`length` betyder nu "inte 3–30 tecken"), `handle_user_upgrade` (genererade namn fylls ut till minst 3 tecken, t.ex. med siffror) och appens regler i `lib/db/profile.ts`.
- **Befintliga handles på 2 tecken:** räkna dem i rapporten innan migrationen skrivs. Finns några: migrationen förlänger dem automatiskt (t.ex. med siffror tills de är lediga) innan checken läggs på, och `handle_set_by_user` behålls. Skriv vilka som ändras.
- **Reserverade namn:** en lista i databasen (tabell i `private` eller en funktion) som `handle_available` ger `taken` för och som checken eller en trigger stoppar. Minst: `me`, `kroona`, `admin`, `support`, `hjalp`, `help`, `info`, `kontakt`, `official`, `team`, `system`, `moderator`, samt alla som börjar på `kroona`. Lägg till fler du tycker behövs och skriv dem i rapporten. Syftet är att ingen ska kunna utge sig för att vara Kroona.
- `db:verify`: 2 tecken nekas, 3 går, reserverade nekas (även `kroonasupport`), `handle_available` ger rätt svar.

### 2. Adressen `/profile/<användarnamn>`
- Routens parameter är användarnamnet för alla profiler. `me` betyder den egna profilen, som i dag.
- Hämta profilen på `handle` i stället för `slug`. Publik profil krävs för andra än ägaren, som i dag (privata profiler kommer i 144b).
- **Vidarebefordran:** gamla adresser med de påhittade personernas slug (`/profile/maja` osv.) leder till rätt användarnamn, så att länkar i data och seed fortsätter fungera. Enklast i appen (slå upp på slug om handle inte träffar); ingen tabell behövs om det räcker.
- Byt alla navigeringar till profiler så att de skickar användarnamnet: följarlistor, Personer i Sparat, ProfileCard, "Samling av …" i Samlingsdetalj, ägaren av en delad önskelista (`useOwnerProfileSlug` blir `useOwnerProfileHandle`).
- `fetchPeople` och `fetchCollections` ska inte längre kräva `slug` för att en publik användare ska räknas med där personer redan visas (t.ex. "Samling av <namn>" på en riktig användares publika samling). Ändra inte vilka samlingar som visas på Hem; det är redaktionellt.
- Byter någon användarnamn ska en öppen profilsida och cachen inte gå sönder: invalidera profilfrågorna när det egna namnet ändras.

### 3. Docs
- `fas05-datamodell.md`: handle-formatet, de reserverade namnen och att profiler nås på handle (rad i "Tillägg vid bygget").
- `wireframes.md` §9 (Användarnamn): "3–30 tecken, a–z och 0–9, vissa namn är reserverade".
- `plan.md`: 144a klar.

## Inte i den här briefen
- Privata profiler för andra, följförfrågningar, följare, notiser (144b).
- Sök efter personer (idébanken).
- Dela profil som länk (kräver universal links, brief 140).

## Verifiera
- `npx tsc --noEmit`, Metro-check och `npm run db:verify` (efter att Daniel kört migrationen).
- Teststeg för Expo Go: öppna Maja från Hem och från Följer; gammal adress med slug leder rätt; den egna profilen via panelen; en riktig publik profil via ägaren av en delad önskelista (två konton); byt användarnamn och öppna profilen igen; försök ta `ab`, `me`, `kroona` och `kroonahjalp` i Inställningar › Profil › Användarnamn.

## Rapport och commit
- Skriv migrationen men kör den inte. Daniel kör den själv, ett kommando per rad i rapporten.
- `docs/briefs/144a-rapport.md`: vad som gjordes, **alla beslut du tog själv**, fynd, teststeg.
- Committa och pusha när tsc och Metro är gröna. Ta med de redan ändrade `docs/spec-forslag.md`, `docs/plan.md`, `docs/idebank.md`, `docs/wireframes.md` och den här briefen.

## Tillägg (Daniel 2026-12-22): företagens namn är reserverade

Företag ska kunna få det användarnamn de vill ha, och privatpersoner ska inte kunna ta det först.

- **Varumärken och organisationer reserverar sina namn automatiskt.** Ett användarnamn är upptaget för privatpersoner om det, efter normalisering (gemener, bara a–z och 0–9: "J.Lindeberg" → `jlindeberg`, "H&M" → `hm`, `nordic-nest` → `nordicnest`), är lika med en organisations `slug` eller namn, eller ett varumärkes `slug`, namn eller något av dess `aliases`. Gäller alla varumärken, även de utan ägare (t.ex. HomeRooms). Gör kontrollen i samma funktion som de reserverade namnen, så att `handle_available` ger `taken` och triggern stoppar det. Ingen kopia av namnen: läs tabellerna direkt, så att ett nytt varumärke från en inläsning reserveras utan vidare. Index om det behövs för fart.
- **Befintliga användare som krockar** med ett varumärke eller en organisation: ändra dem inte automatiskt, lista dem i rapporten.
- **Kortare namn för företag:** ingen ändring nu. Företagen har inga användarnamn i appen än (de har sidor på `/partner/<slug>`). När de får det (Fas 1, via portalen) sätts namnet av Kroona-admin och får vara kortare än 3 tecken, t.ex. `hm`. Lägg inget gränssnitt för det nu, men låt formatkontrollen för användare vara den enda platsen där 3-gränsen sitter, så att den går att lyfta för företag senare.
- `db:verify`: `hm`-liknande fall täcks redan av längden; lägg till att `jlindeberg`, `nordicnest` och ett oägt varumärke från HomeRoom nekas för en vanlig användare.
- `fas05-datamodell.md`: skriv regeln under handle-formatet.
