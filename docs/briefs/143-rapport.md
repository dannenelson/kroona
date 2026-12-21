# Rapport brief 143: omslagsbild, bio och sociala kanaler på profilen

*2026-12-21. tsc och Metro gröna. Migrationen är skriven men inte körd. Appen är inte provad i simulatorn eller Expo Go.*

## Kommandon (kör i den här ordningen)
```
npx supabase db push --remote --yes
npm run db:seed
npm run db:verify
```
`db:seed` ger Maja och Oskar omslagsbild och kanaler. Seeden laddar upp katalogens bilder igen som vanligt.

## Gjort

### Databas
Migrationen heter `supabase/migrations/20261221140000_profile_top.sql`.
- **Nya kolumner:** `profiles.cover_url` (text) och `profiles.social` (jsonb, standard `{}`).
- **Triggern `profiles_check_extras`** gäller ändringar via API:t, som namnet.
  - Bara riktiga konton kan ändra bio, kanaler och omslag. Annars kommer felkoden `42501`.
  - **Bio:** trimmas, radslut blir `\n`, och tom blir null. Högst 160 tecken (som `char_length`) och 3 radbrytningar, annars `23514`.
  - **Kanaler:** ska vara ett objekt med kända tjänster och textvärden. Värdet trimmas, ett inledande @ tas bort och versaler blir gemener. Ett tomt värde tar bort kanalen. Ogiltigt namn eller okänd tjänst ger `23514`.
- **Läsning:** RLS på `profiles` gäller hela raden. De nya fälten syns alltså med samma regler som i dag, och en privat profil visar inget nytt för andra.
- **Bucketen:** policyerna för `avatars` gäller bara mappen, inte filnamnet. Ingen ändring behövdes. `delete-account` tar redan bort hela mappen, alltså även omslaget.
- **SQL mot appen:** jag provade databasens reguljära uttryck mot appens med 23 namn per tjänst i en ren läsfråga. Svaren var lika.

### Appen
- **`lib/social.ts`:** tjänster, ordning, regler, adresser, och reglerna för bion.
- **`lib/avatarFile.ts`:**
  - Omslaget laddas upp som `<user_id>/cover-<tidsstämpel>.jpg`. Det beskärs i mitten till 4:3 (ur `profileHero`) och skalas ned till högst 1 600 px bredd.
  - **Fynd och rättning:** förut tog uppladdning av en profilbild bort *alla* andra filer i mappen, vilket skulle ha raderat omslaget. Nu städar varje sort bara sina egna filer.
- **Bildmenyn (`useAvatarMenu.ts`)** är generell. `useCoverMenu` har samma meny (Ta foto · Välj från bilder · Ta bort bild), väljarens beskärning i 4:3 och den bakre kameran.
- **Inställningar › Profil** har ordningen Profilbild · Omslagsbild · Visningsnamn · Användarnamn · Bio · Sociala kanaler.
  - **Omslagsbild:** visar en miniatyr eller "Ingen".
  - **Bio:** visar början av texten, och steget har ett flerradigt fält med räknaren "N/160".
  - **Sociala kanaler:** visar "N kanaler" eller "Inga". Steget har ett fält per tjänst, och Spara sparar alla.
- **Profildetalj:**
  - **Med omslag:** `ProfileHero` (cover, parallax, toning). Avataren överlappar nederkanten till vänster med en ring, och knappen står till höger. Texten är vänsterställd.
  - **Utan omslag:** den centrerade toppen som förut.
  - **I båda lägena:** bio med radbrytningar och raden med kanaler. `ProfileHero` har nu valfria `boundary` och `title`.
  - **Den egna profilen** visar samma sak ur den egna profilen.
- **`db:verify`:** nya regeltest (`scripts/verify-profile-top.ts`) och databaskontroller i `verify-db.ts`:
  - för lång bio och för många radbrytningar
  - okänd tjänst och ogiltigt namn
  - en adress i stället för ett namn
  - @ som tas bort och tomt fält
  - gäst som försöker skriva
  - en annan användare som försöker ändra någons profil
  - privat och publik läsning
- **Seed:** Maja och Oskar får omslagsbild och kanaler.

### Docs
- `fas05-datamodell.md`: tabellen Användare och en rad i "Tillägg vid bygget".
- `designsystem.md`: Profildetaljens topp, raden med kanaler, och stegen Bio och Sociala kanaler.
- `ikonlista.md`: märkesikonerna är nu i bruk.
- `plan.md`: 143 är avbockad.
- `wireframes.md`: se avvikelser nedan.

## Egna beslut
- **Teckenregler per tjänst (lite strängt).** Alla tjänster sparas med gemener, eftersom namnen inte skiljer på versaler och gemener.
  - **Instagram:** 1–30 tecken, a–z 0–9 `.` `_`. Inte punkt först eller sist, och inte två punkter i rad.
  - **TikTok:** 2–24 tecken, a–z 0–9 `.` `_`. Inte punkt sist.
  - **Pinterest:** 3–30 tecken, a–z 0–9 `_`.
  - **YouTube (handtaget):** 3–30 tecken, a–z 0–9 `.` `_` `-`. Inte punkt först eller sist. YouTube tillåter fler skript (t.ex. å), men de nekas här.
- **Adresser:**
  - `https://www.instagram.com/<namn>/`
  - `https://www.tiktok.com/@<namn>`
  - `https://www.pinterest.com/<namn>/`
  - `https://www.youtube.com/@<namn>`

  Namnet URL-kodas. Tjänstens app öppnas om den fångar adressen (universal link), annars webben.
- **Ikoner:** de befintliga märkesikonerna `some-instagram`, `some-tiktok`, `some-pinterest` och `some-youtube` (`brandIconRegistry`), 20 i `textPrimary`. Jag lade inte till några nya filer.
- **Beskärning:**
  - Väljarens förhållande är `[round(COVER_ASPECT × 3), 3]` = 4:3, så det följer `profileHero`.
  - `prepareCover` beskär ändå mitten om väljaren gav något annat.
  - JPEG-kvaliteten är 0,8, samma som profilbilden. En bild på 1 600 × 1 200 bör hamna under bucketens gräns på 1 MB, men det är inte provat med riktiga foton.
- **Seed-personernas bilder:** katalogens produktbilder, samma källa som samlingarnas omslag. Maja har produkt 1 och Oskar produkt 20.
- **Seed-personernas kanaler:** påhittade demonamn, t.ex. `kroonademo.maja`, så att inga riktiga personers konton länkas. Ett tryck öppnar troligen en sida om att kontot inte finns.
- **Majas bio** har fått en radbrytning, så att det syns att radbrytningar visas.
- **Omslagets placering:** knappen står till höger med nederkanten i linje med avataren. Ringen är `spacing.xs`.
- **Ingen bio:** när bion saknas tas tomraden bort och knappen får `spacing.md` ovanför.
- **Felhantering:** om ett namn går igenom appens kontroll men databasen säger nej, visas "Något användarnamn godtogs inte" under fälten. Det bör inte hända, eftersom reglerna är lika.
- **Gästspärren** sitter i triggern, eftersom RLS-policyerna inte ser vilken kolumn som ändras.

## Avvikelser från wireframes (uppdaterade i `wireframes.md` §4 och §9)
- **⋯ på covern:** ingen. Briefen säger att inget ska läggas i ⋯ än, och en tom meny vore förvirrande. Den kommer med brief 145.
- **Utan omslagsbild:** wireframes sa "avatar och knapp på samma rad", men briefen sa "dagens topp, oförändrad". Jag följde briefen, så knappen står under texten som förut. Säg till om du vill ha raden.
- **§9 Profil:** "Senare (brief 143)" är ersatt med den byggda ordningen.

## Fynd
- **Efter Daniels körning (2026-12-21), rättat av Daniel:**
  - **Seed:** `scripts/seed.ts` ger nu företagsanvändarna `social: {}` och `cover_url: null`. En upsert med flera rader fyller saknade kolumner med null, och `social` är not null.
  - **Rättigheter:** migrationen `20261221150000_profile_top_grant.sql` ger authenticated execute på `private.social_username_valid`. Triggern körs som användaren, så utan rättigheten nekades varje ändring av kanalerna med `42501`.
  - Båda är körda och `db:verify` är grön.
- **Avvikelse återställd:** toppen utan omslagsbild ändrades i brief 143b till samma vänsterställda uppbyggnad som med omslagsbild.
- Profilbildens städning skulle ha raderat omslaget (se ovan). Det är rättat.
- Omslaget i appen läses ur `Person.coverUrl` från `people`-frågan, och för den egna profilen ur `useOwnProfile`. Ett nytt omslag syns direkt på den egna profilen. Personlistan hämtas om i bakgrunden.

## Teststeg (Expo Go, efter migration och seed)
1. **Omslagsbild:** gå till Inställningar › Profil › Omslagsbild › Välj från bilder.
   - Beskärningen ska vara 4:3, och miniatyren ska synas i raden.
   - På egen profil (överdelen i panelen) ska covern, avataren med ring och Redigera profil synas.
   - Byt bild: den nya ska synas, och den gamla filen ska vara borta i Storage (`<id>/cover-…`).
   - Ta bort bild: raden ska visa "Ingen" och profilen ska få den centrerade toppen.
   - Kontrollera att profilbilden finns kvar efter allt detta.
2. **Bio:**
   - Skriv mer än 160 tecken: felraden ska synas och Spara ska vara grå.
   - Gör 5 rader: "högst 3 radbrytningar" ska synas.
   - Spara en bio med 2 rader: den ska visas med radbrytningar på profilen.
   - Töm fältet och spara: bion ska vara borta.
3. **Sociala kanaler:**
   - Skriv "@Maja.Lind" i Instagram och spara. Det ska sparas som "maja.lind".
   - Skriv "maja.lind" i Pinterest: regeln ska synas under fältet och Spara ska vara grå.
   - Töm ett fält och spara: kanalen ska försvinna.
   - Raden i Inställningar ska visa "N kanaler" eller "Inga".
4. **Kanalen på profilen:** tryck på en kanal. Tjänstens app eller sida ska öppnas med rätt namn.
5. **Påhittade personer:**
   - Maja och Oskar (från Hem eller Sparat › Följer) ska ha cover, kanaler, och zoom till avataren som förut.
   - Övriga personer ska ha den centrerade toppen.
6. **Privat profil:** gör din profil privat. Ingen annan ska se den eller något nytt på den. Själv ser du raden "Din profil är privat".
7. Gör om stegen i ljust och mörkt tema. Tillbakapilen ska synas på covern.
8. **VoiceOver:** varje kanal ska läsas som "Instagram, @namn, länk". Räknaren läses som "N/160 tecken".
