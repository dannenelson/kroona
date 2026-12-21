# Brief 143b: profiltoppen utan omslagsbild vänsterställd

*Från Claude (designtråden), 2026-12-21. Uppföljning av brief 143 efter Daniels test: toppen ska se likadan ut med och utan omslagsbild (Daniel 2026-12-21). Bara appen, ingen databasändring. `wireframes.md` §4 punkt 2 är redan uppdaterad.*

## Gör
1. **Profildetaljen utan omslagsbild** (`app/profile/[id].tsx`): ersätt den centrerade toppen med samma uppbyggnad som med omslagsbild, bara utan covern.
   - Avataren 96 till vänster och knappen (Följ/Följer eller Redigera profil, samma `Pill`) till höger på samma rad, nederkanterna i linje, under tillbakapilen. Ingen ring runt avataren när det inte finns någon cover bakom.
   - Texten vänsterställd under: namn, "Din profil är privat …" på den egna privata profilen, @handle, "N följare · M samlingar", bio, kanaler. Samma avstånd som med omslagsbild.
   - Tillbakapilen i den vanliga tonen (inte `photo`).
   - Avataren är fortfarande zoommålet, och övergången ska fungera som i dag.
   - Ingen tom yta ovanför avataren utöver det tillbakapilen behöver.
   - Återanvänd samma komponent eller stil som toppen med omslagsbild, så att de två lägena inte kan glida isär.
2. **`designsystem.md`:** ändra *Utan omslagsbild* i Profildetaljens topp efter det nya.
3. **Committa även de två filerna som ligger ändrade på disk:** `scripts/seed.ts` (företagsanvändarna får `social: {}` och `cover_url: null`, eftersom en upsert med flera rader fyller saknade kolumner med null) och den nya migrationen `supabase/migrations/20261221150000_profile_top_grant.sql` (execute på `private.social_username_valid` för authenticated; triggern körs som användaren). Båda är redan körda av Daniel och `db:verify` är grön. Lägg till dem som fynd i `docs/briefs/143-rapport.md`.

## Verifiera
- `npx tsc --noEmit` och Metro-check.
- Teststeg för Expo Go i rapporten: en person utan omslagsbild (någon annan än Maja och Oskar), den egna profilen utan omslagsbild, privat och publik, och Maja med omslagsbild för jämförelse. Ljust och mörkt tema.

## Rapport och commit
- Kort `docs/briefs/143b-rapport.md` med vad som gjordes och **egna beslut**.
- Committa och pusha när tsc och Metro är gröna. Ta med `docs/wireframes.md` och den här briefen.
