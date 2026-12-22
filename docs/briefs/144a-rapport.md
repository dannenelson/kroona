# Rapport brief 144a: riktiga profiler nås via användarnamnet

*2026-12-22. tsc och Metro gröna. Migrationen är skriven men inte körd. `db:verify` för de nya delarna körs efter migrationen.*

## Kör (Daniel)

```
npx supabase db push --remote --yes
npm run db:verify
```

## Räknat före migrationen
- **Handles på 2 tecken:** 0 (av 8 med handle: alihaddad, daniel, dannenelson, elinek, majalind, nelson, oskarberg, saranilsson). Migrationen förlänger ändå eventuella sådana innan checken läggs på, och `handle_set_by_user` behålls.
- **Handles som krockar med reserverade namn eller med företagens namn:** 0. Inga ändras (enligt tillägget skulle de bara listas).

## Vad som gjordes

### Databasen (`supabase/migrations/20261222090000_handle_rules.sql`)
- **`private.handle_normalize`:** gemener, å/ä → a, ö → o, bara a–z och 0–9.
- **`private.handle_reserved(handle)`:** en fast lista, allt som innehåller `kroona`, och företagens namn. Företagen räknas med via en organisations `slug`/namn och ett varumärkes `slug`/namn/alias, normaliserat som ovan och läst direkt ur tabellerna. Alla varumärken räknas, även de utan ägare.
- **`profiles_handle_format`:** `^[a-z0-9]{3,30}$`. Den är den enda platsen i databasen där 3-gränsen sitter.
- **Triggern `profiles_check_handle`:** nekar med `23514` och meddelandet `handle_reserved` när en användare (anon/authenticated) själv byter till ett reserverat namn.
- **`handle_available`:** `length` gäller nu "inte 3–30 tecken", och reserverade namn ger `taken`.
- **`generate_handle`:** fyller ut till minst 3 tecken med `1` (`Al` → `al1`) och hoppar över reserverade namn (`J.Lindeberg` → `jlindeberg2`). Reservnamnet är `anvandare` i stället för `kroona`.

### Appen
- **Adressen** är `/profile/<användarnamn>` för alla profiler och slås upp på handle.
  - De påhittade personernas gamla slug (`/profile/maja`) visar samma profil, som reserv.
  - `me` och det egna användarnamnet visar den egna profilen, även när den är privat.
- **Byte av användarnamn med en öppen profilsida:** sidan fäster personen vid användarens id när den har hittats, så att den inte går sönder när användarnamnet byts.
  - `updateHandle` invaliderar personlistan och ägarraden (`ownerProfile`).
  - Ett reserverat namn som databasen nekar visas som "upptaget".
- **Navigeringar som nu skickar användarnamnet:**
  - Följer-listan (`profileParam`).
  - ProfileCard (ny prop `handle`).
  - "Samling av …" (`getCurator` ger `profileId`).
  - Mottagarna i delningsarket (`profileHandle`).
  - Ägaren av en delad önskelista (`useOwnerProfileHandle`).
- **`fetchPeople`** hämtar alla publika profiler. **`fetchCollections`** har fått `allPeopleCollections` (alla publika profilers samlingar, för profilsidan och Samlingsdetalj). `peopleCollections` (Hem) är oförändrad.
- **HandlePage:** 3–30 tecken, och texten är "Använd 3–30 tecken.".

### Docs och verifiering
- `fas05-datamodell.md`: en ny rad i "Tillägg vid bygget", och handle-raden hänvisar dit.
- `wireframes.md` §9: texten för Användarnamn.
- `plan.md`: 144a är byggd.
- `db:verify`, ny del Användarnamn (brief 144a):
  - 2 tecken nekas och 3 går.
  - Dessa nekas: `kroona`, `kroonasupport`, `kroonahjalp`, `admin`, `support`, `jlindeberg`, `nordicnest`, samt det första oägda varumärket från HomeRoom-inläsningen.
  - Det förra namnet ligger kvar efter ett nekat byte.
  - `handle_available` ger rätt svar för alla fall.
  - Genererade namn har minst 3 tecken och är aldrig reserverade.
  - Relay-kontrollen väntar sig `anvandare…` efter migrationen och `kroona…` före.

## Beslut jag tog själv
- **Fler reserverade namn än briefens:**
  - administrator, contact, officiell, mod, staff, root, owner
  - security, sakerhet, privacy, integritet, press, media, legal, villkor, terms
  - kundtjanst, kundservice, customerservice, noreply, abuse
  - api, www, app, profil, profile, installningar, settings, null, undefined
- **Allt som *innehåller* `kroona` är reserverat, inte bara det som börjar så.** Det stoppar också `teamkroona` och `realkroona`.
- **Trigger, inte check, för reserverade namn.** Kontrollen läser tabellerna, och en check ska inte göra det. Triggern gäller bara när handle ändras och bara appens roller. Kroona-admin kan alltså ge ett företag dess namn i Fas 1. Befintliga krockar ligger kvar orörda.
- **Inget index:** 78 varumärken och 12 organisationer.
- **`Person.id` är oförändrat** (slug för de påhittade, användarens id för riktiga). Följningar och nycklar hänger på det. Bara adressen är användarnamnet (`profileParam`).
- **Hem är oförändrat:** `Person.featured` (har slug) gör att "Fler i din stil" bara visar de påhittade personerna. Hemma bland samlingarna visas bara de påhittade personernas, som förut.
- **Följ en riktig publik profil fungerar nu.** Följindexet nycklar riktiga användare på deras id, och en okänd uuid följs direkt (indexet byggs då om). Utan det hade Följ-knappen på en riktig profil inte gjort något.
- **Den gamla slug-adressen byts inte ut mot användarnamnet.** Profilen visas direkt; adressen syns inte i appen.
- **Ett reserverat namn nekas som `23514` med meddelandet `handle_reserved`,** som appen visar som "upptaget".

## Fynd
- Före migrationen gav `generate_handle` `kroona` till konton utan namn (relay-adress). Det namnet är nu reserverat. Inga sådana konton finns i dag.
- **Fel i min migration, rättat av Daniel (`20261222093000_generate_handle_fix`):** `rpad(stem, 3, '1')` kortar också av en längre text till 3 tecken, så genererade handles blev t.ex. `ver`, `anv` och `jli`. Rättelsen fyller bara ut när stammen är kortare än 3 tecken. Committad med brief 144b.
- Om en egen privat profil öppnas via det egna användarnamnet innan den egna profilen har laddats, kan "Personen finns inte" synas ett ögonblick. Panelen använder `me`, så det märks bara i ovanliga fall.

## Teststeg (Expo Go, efter migrationen)
1. Öppna Maja från Hem (Fler i din stil) och från Sparat › Följer. Profilen öppnas.
2. Öppna en gammal adress med slug (t.ex. från "Samling av Maja" i en sparad länk). Den leder rätt.
3. Öppna den egna profilen via panelen (Visa profil).
4. Med två konton: dela en önskelista och tryck på "Önskelista av <namn>" hos mottagaren. Den riktiga publika profilen öppnas, med samlingar och Följ.
5. Byt användarnamn i Inställningar › Profil › Användarnamn och öppna profilen igen. En profilsida som redan var öppen ska fortsätta fungera.
6. Försök ta `ab` ("Använd 3–30 tecken."), samt `me`, `kroona`, `kroonahjalp`, `jlindeberg` och `nordicnest` ("Användarnamnet är upptaget.").
