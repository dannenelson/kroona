# Brief 133: ladda upp egen profilbild

*Från Claude (UX-tråden), 2026-12-15. Beslut: Daniel, 2026-12-15. Bygger på brief 123: egen bild först, annars färg och initial.*

## Flöde
1. **Ingångar:**
   - Tryck på den egna avataren på Profil (`app/me.tsx`).
   - Raden **Profilbild** i Inställningar → Konto.
2. **Menyn** som öppnas (systemets action sheet eller appens meny, samma som andra val i Inställningar):
   - **Ta foto**
   - **Välj från bilder**
   - **Ta bort bild**, bara när en egen bild finns. Destruktiv.
3. **Beskärning:** använd systemets beskärare via `expo-image-picker` med `allowsEditing` och `aspect` 1:1. Bilden visas i cirkel överallt.
4. **Bearbetning:** skala till 512 × 512 och spara som JPEG med kvalitet runt 0,8 (`expo-image-manipulator`). Ta bort EXIF-data, inklusive plats.
5. **Under uppladdningen:**
   - Visa den nya bilden direkt i avataren, med en svag laddningsindikator ovanpå.
   - Lyckas uppladdningen: sätt `profiles.avatar_url` och invalidera de frågor som visar avataren.
   - Misslyckas den: återställ den gamla bilden, eller färg och initial, och visa en snackbar med felikonen, till exempel "Profilbilden kunde inte sparas".
6. **Ta bort bild:** nollställ `avatar_url` och ta bort filen. Därefter visas färg och initial enligt brief 123.

## Vem
- Bara riktiga konton. En gäst som trycker får samma inloggningssteg som när man gör något publikt (brief 91). Efter inloggningen öppnas menyn.

## Behörigheter
- Systemets fråga om kamera eller bilder visas först när man väljer Ta foto eller Välj från bilder.
- Har användaren nekat tidigare: visa en kort förklaring med knappen "Öppna Inställningar" (`Linking.openSettings`).
- Lägg till texter för `NSCameraUsageDescription` och `NSPhotoLibraryUsageDescription` i app.json, på svenska och korta. Exempel: "Kroona använder kameran för att ta din profilbild."

## Lagring (Supabase)
- En publik bucket `avatars`. Filen heter `<user_id>/<tidsstämpel>.jpg`, så att en ny bild får en ny adress och inte fastnar i cachen.
- Policyer:
  - alla får läsa,
  - en användare får bara skriva och ta bort i sin egen mapp, och bara om kontot inte är anonymt.
- Den gamla filen tas bort när en ny sparas.
- **Skriv migrationen men kör den inte.** Daniel kör den själv. Skriv kommandot i rapporten.

## Visning
- `Avatar` (brief 123) visar redan `avatar_url` först. Kontrollera att bilden syns på alla ställen: Hem-toppen, Profil, Profildetalj, kuratorchippet och raderna i Följer, och att färgen ligger som bakgrund medan bilden laddar.

## Inte
- Ingen moderering eller rapportering av bilder. Den ligger i plan.md.
- Ingen egen beskärare.
- Inga filter.

## Docs
- Uppdatera wireframes.md (Profil, Inställningar → Konto), designsystem.md (Avatar) och fas05-datamodell.md (bucket och policyer).

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.
- Lägg till en kontroll i db:verify av att en användare inte kan skriva i en annan användares mapp och att en anonym användare inte kan skriva alls.
- Testlista för Daniel.

Rapport: `docs/briefs/133-rapport.md`.
