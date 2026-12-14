# Rapport brief 123: personavatarer med färg och initial

Klar 2026-12-14. En commit efter grön tsc, Metro (`expo export --platform ios`), `db:verify` (med det nya enhetstestet) och `feed:verify`.

**Kvar för dig:** se avatarerna på enheten i ljust och mörkt läge.
- **Hem-toppen och Profil**, inloggad och som gäst.
- **Profildetalj, Sparat → Följer och kuratorchippet** på Samlingar för dig.

## Skärmar med den nya avataren
- **Hem-toppen** (`components/Header.tsx`, 40): den egna profilen. Gäst: personikonen som förut.
- **Profil** (`app/me.tsx`, 96): den egna profilen. Gäst: personikonen.
- **Profildetalj** (`app/profile/[id].tsx`, 96).
- **Sparat → Följer**, personraderna (`app/(tabs)/saved.tsx`).
- **Kuratorchippet** på samlingskort (`components/PopularCollectionsRow.tsx`, 20).
- **Även förhandsvisningen i "Gör profilen publik"** (`components/auth/PublishProfileStep.tsx`, 32). Den visar den egna profilen och skulle annars avvika från Profil. Den står inte i briefen.

**Oförändrade:**
- **Varumärkesavatarer:** `BrandLogo`s initialcirkel och `ProfileCard`.
- **`ProfileCard` för personer i "Fler i din stil" på Hem:** den ritar sin egen neutrala cirkel och inte `Avatar`, och den står inte i briefens lista. Se "Utanför uppgiften".

## Gjort
- **Palett:** `avatarPalette` (de åtta färgerna) och `avatarInk` (vit) i `theme/colors.ts`, samma i båda temana, exporterade från `theme`.
- **Färgval:** `avatarColorIndex(id, count)` i `lib/avatar.ts`, FNV-1a (32 bitar) modulo 8.
- **Initial:** `avatarInitial(name, handle)`. Den tar första bokstaven eller siffran (`\p{L}`/`\p{N}`) med versal och hoppar över "@" och emoji. Saknas namnet används handle, och annars blir det `undefined`, alltså personikonen.
- **`Avatar`:** nya props `personId`, `imageUrl`, `name` och `handle`.
  - Med `personId` gäller ordningen egen bild → färg med en vit initial i 600 → personikonen.
  - Bilden visas med `expo-image` på avatarfärgen, så färgen syns medan den laddar.
  - Storleksstegen är oförändrade (`micro` / `body` / `title1`). Hem-toppens `initialStyle` styr fortfarande storleken, men vikten och färgen sätts av avataren.
  - Utan `personId` är avataren neutral som förut (varumärken).
- **Data:**
  - `profiles.avatar_url` hämtas nu för publika personer (`PROFILE_SELECT`, `toPerson` → `Person.userId` och `avatarUrl`) och för den egna profilen (`fetchOwnProfile` → `OwnProfile.avatarUrl`).
  - `useProfileDisplay()` ger `avatar` med `personId` (sessionens användar-id), `name`, `handle` och `imageUrl`.
- **Enhetstest** (`scripts/verify-avatar.ts`, i `db:verify`):
  - Samma id ger samma färg (50 anrop per id).
  - Fasta FNV-1a-värden ("" → 5, "a" → 4, "foobar" → 0).
  - Alla 8 färger används (400 id).
  - Sju fall för initialen.
  - Paletten mot vit text.

## Egna beslut
- **Färgen räknas på `profiles.id` (uuid).** För dummypersonerna används alltså inte slugen (`p-maja`). Färgen ändras därmed inte om slugen eller namnet ändras.
- **En initial i stället för två:** de påhittade personerna hade två initialer i `profiles.initial` (t.ex. "ML"). Nu visas en, enligt beslutet. Fältet `initial` finns kvar i datan men används inte av personavataren.
- **Ett riktigt konto som saknar både namn och handle** får personikonen, inte första bokstaven i "Namnlös" som förut.
- **Kontrast:** alla färger klarar 3:1 mot vitt (3,6–4,3), men ingen når 4,5. Det räcker för stor text, men i kuratorchippet (20 px, initialen i `micro` 10 px) är det formellt under AA för liten text. Initialen är dekor bredvid namnet i klartext, så jag har låtit det vara.

## Visningsnamnet i dag
- **Fältet:** `profiles.name`. Databasen fyller i det när kontot blir riktigt (`supabase/migrations/20261202090734_permanent_accounts.sql`): från `raw_user_meta_data.full_name` (Apple) om det finns, annars delen före "@" i e-postadressen. Fältet skrivs inte över om det redan har ett värde.
- **Ändra namnet:** användaren kan inte ändra det i Inställningar i dag. Där går bara användarnamnet (handle) att ändra (`makeHandleEditStep`), och det finns ingen uppdatering av `name` i appen. Jag har inte byggt något nytt.

## Avvikelser
- **Inte testat på enhet.**
- **Ingen bild i dag:** ingen profil har `avatar_url`, så alla visar den genererade avataren. Bildvägen är bara typkontrollerad.

## Utanför uppgiften
- **"Fler i din stil" på Hem:** `ProfileCard` visar personer med en egen neutral initialcirkel (76). Ska personerna där få samma avatar behöver kortet `userId` och `Avatar`. Datan för raden bär i dag bara slug och initial.
