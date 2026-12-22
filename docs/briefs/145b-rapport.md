# Rapport brief 145b: dolda bilder går inte att nå, och texten i Publik profil

*2026-12-22. Migrationen är skriven men inte körd. Två Edge Functions ska deployas.*

## Kör (Daniel)

```
npx supabase db push --remote --yes
npx supabase functions deploy moderate-image
npx supabase functions deploy delete-account
npm run db:verify
```

Ladda sedan upp innehållet i `portal/dist/` (`index.html` och `assets/`) till portal.kroona.com på Loopia.

`db:verify` kördes före migrationen: 326 kontroller gröna, och delen Dolda bilder hoppades över med en varning. Efter migrationen och deployen kontrolleras den också.

## Vad som gjordes

### 1. Dolda bilder
- **Vägen jag valde:** en ny Edge Function, `moderate-image`, som portalen anropar.
  - En fil kan inte flyttas mellan buckets i SQL; det kräver Storage-API:t med service role.
  - Funktionen godtar en inloggad Kroona-admin (som `import-feed`) eller projektets hemliga nyckel (för `db:verify`).
  - Databasfunktionerna anropas med adminens session, så att "hanterad av" blir rätt. Filerna hanteras med service role.
- **Dölj:**
  1. `admin_hide_profile_part` döljer i profilen, skickar notisen, markerar rapporterna och ger filens sökväg.
  2. Funktionen flyttar filen från `avatars` till den privata bucketen `moderation` under samma sökväg (kopia, sedan bort).
  3. Den publika adressen ger 404.
- **Visa igen:**
  1. `admin_hidden_path` ger sökvägen.
  2. Funktionen flyttar tillbaka filen.
  3. `admin_show_profile_part` sätter adressen igen.
  - Visa igen fungerar nu för alla delar, även namn och bio. Portalen har knappen Visa igen på varje dold del.
- **Ordningen:** vid Dölj ändras databasen först, vid Visa igen flyttas filen först. Ett avbrott lämnar därför aldrig en synlig adress till en dold bild, och båda går att köra om. Flytten tål att filen redan ligger på rätt ställe.
- **Ägaren ser sitt original via en signerad adress:**
  - `own_hidden_content` ger nu också `storage_path`.
  - `fetchOwnProfile` skapar en signerad adress (en timme) med ägarens egen session (`lib/hiddenImages.ts`).
  - En regel på `storage.objects` låter ägaren (egen mapp) och Kroona-admin läsa i `moderation`. Ingen annan kan skapa en adress, och ingen laddar upp där.
  - Bilder som dolts före 145b har ingen sökväg och visas med den gamla adressen.
- **Ägaren byter eller tar bort bilden:**
  - Triggern från brief 145 tar bort flaggan och raden i `hidden_content`.
  - Därefter tar appen bort filen i `moderation` (`removeHiddenFiles` i `lib/avatarFile.ts`).
  - En regel tillåter det bara när filen inte längre är dold (`private.moderation_file_hidden`), så ägaren kan inte ta bort en bild som fortfarande är dold.
- **Radera konto:** `delete-account` tömmer användarens mapp i både `avatars` och `moderation`.
- **Portalen:** dolda bilder visas via en signerad adress (tio minuter). `admin_report` ger sökvägarna i `hidden_paths`. Dölj och Visa igen för bilder går genom funktionen, och för namn och bio direkt i databasen.

### 2. Texten om riktlinjerna
Där publicering stoppas för att riktlinjerna inte är godkända visas nu "Godkänn Kroonas riktlinjer för att publicera." med en väg till arket:
- **Växeln Publik profil:** i snackbaren, med knappen Godkänn. Tidigare visades nätverksfelet.
- **Namn, Bio, Användarnamn och Kanaler:** under fältet, med länken Godkänn. `ProfileFieldPage` har fått `messageAction`.
- **Profilbild och omslagsbild:** i snackbaren, med knappen Godkänn.
- **Publik samling** (skapa eller ändra; sparas optimistiskt): i snackbaren, med knappen Godkänn. `GuidelinesGate` tar emot felet via `onUserDataError`, och `UserDataErrors` hoppar då över sitt vanliga fel.
- **Arket Gör profilen publik:** texten i arket, och arket för riktlinjerna öppnas ovanpå. Godkänn går tillbaka hit.
- **Gemensamt:** `useGuidelinesPrompt()` (`open` och `show`) och `guidelinesFlowStep` i `components/auth/GuidelinesGate.tsx`. `setPublic` svarar nu `ok`, `guidelines` eller `failed`. `isBannedWords` och `isGuidelinesRequired` tar emot vilket fel som helst.

### Dina ändringar och skripten
- Dina ändringar är med i committen: `lib/guidelinesConfig.ts`, `lib/guidelines.ts`, `scripts/verify-db.ts` och `20261222160000_text_normalize_invisible.sql`. De står som fynd i `145-rapport.md`.
- **Nytt skript `npm run check:no-expo`** (`scripts/check-no-expo.ts`):
  - Följer alla importer från `scripts/`, även via `lib/`, `data/` och `theme/`, och stannar om någon fil drar in `expo` eller `expo-*`.
  - Typimporter räknas inte. `react-native` och `lib/supabase` räknas inte heller, eftersom de ersätts i Node.
  - Inga skript drar in Expo i dag.
  - Jag provade att den slår till: en tillfällig import av `lib/guidelines.ts` gav felet med hela kedjan.
- `lib/db/profile.ts` läser versionen från `lib/guidelinesConfig.ts`.

### `db:verify`, ny del Dolda bilder (brief 145b)
- **Dölj:** filen flyttas till `moderation`, den publika adressen svarar inte längre och adressen i profilen är tom.
- **Ägaren** får en signerad adress som fungerar; en annan får ingen.
- **Under tiden bilden är dold:** ägaren kan inte ta bort filen, och ingen kan ladda upp i `moderation`.
- **Visa igen:** filen tillbaka, adressen fungerar och profilen har adressen igen.
- **Ägaren byter bilden:** den dolda filen får tas bort.
- **Visa igen för bion.**
- Hoppas över med en varning före migrationen eller deployen.

### Docs
- `fas05-datamodell.md`: raden Dolda bilder.
- `designsystem.md` §32: texten om riktlinjerna.
- `plan.md`.

## Beslut jag tog själv
- **Edge Function i stället för databasen**, eftersom filen måste flyttas med Storage-API:t. Portalen anropar bara funktionen för bilder; namn och bio går direkt till databasen som förut.
- **Ägaren läser via en regel på bucketen** (bara läsning i egen mapp) i stället för en funktion som skapar adressen. Bucketen är privat, men "bara service role" gäller skrivning.
- **Ägaren får ta bort den dolda filen** först när den inte längre är dold. Det gör att appen kan städa som vid ett vanligt bildbyte, utan service role.
- **Giltighet:** en timme i appen och tio minuter i portalen. Appen läser om profilen oftare än en gång i timmen.
- **Visa igen gäller alla delar**, inte bara bilder. Ägaren får ingen notis när något visas igen.
- **Knappen heter Godkänn** överallt, som i arket.
- **Gör profilen publik:** arket för riktlinjerna läggs ovanpå i stället för en snackbar, eftersom man redan är i ett ark.

## Fynd
- **CDN-cache:** Supabase kan ha en publik bild i sin cache en stund efter att filen tagits bort (gäller adresser som någon redan har öppnat). Storage svarar 404 direkt. `db:verify` frågar med en unik parameter, så den mäter Storage och inte cachen. Hur länge en cachad kopia lever beror på planen (Smart CDN tömmer cachen vid borttagning).
- **Bilden laddas om hos ägaren:** varje gång profilen läses om får ägaren en ny signerad adress, så bilden hämtas igen. Det gäller bara den som har en dold bild.
- **Påhittade personers bilder** ligger inte i `avatars`. Dölj tar bort adressen ur profilen men flyttar ingen fil.
- **Testat lokalt:** migrationen kördes i PGlite i minnet ovanpå migrationerna från 145 och din rättelse. Jag kontrollerade sökvägen, Visa igen (även för text), att ägaren ser sin fil, att andra inte gör det, att ägaren inte kan ta bort filen medan den är dold, och att det går efter ett byte. Alla gav rätt svar. Edge Function kunde inte typkontrolleras här (ingen Deno); den följer mönstret i `import-feed`.

## Teststeg

**Portalen och Expo Go, efter migrationen och deployen**
1. Konto A lägger in en profilbild. Kopiera bildens adress (t.ex. från Supabase Studio › Storage › avatars).
2. Konto B rapporterar A. I portalen › Rapporter › A: Dölj profilbilden och bekräfta.
3. Öppna den kopierade adressen i en privat flik: den svarar inte (404).
4. Portalen visar fortfarande bilden (signerad adress). Raden har nu Visa igen.
5. A ser sin bild och raden "Profilbild: Dold av Kroona …" på sin profil. B ser initialen.
6. Visa igen i portalen. Adressen fungerar igen och B ser bilden.
7. Dölj igen och låt A byta bild. Flaggan försvinner, och i Studio är filen borta ur `moderation`.
8. Ett konto som inte har godkänt riktlinjerna (stäng arket vid start):
   - Inställningar › Integritet › Publik profil på: snackbaren visar texten med Godkänn, och knappen öppnar arket.
   - Ändra bion: texten och länken Godkänn under fältet.
   - Lägg in en profilbild: snackbaren med Godkänn.
   - Gör en samling publik från Skapa: snackbaren med Godkänn.
