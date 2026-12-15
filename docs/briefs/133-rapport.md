# Rapport brief 133: egen profilbild

Klar 2026-12-15 i koden. **Uppladdningen fungerar först när du har kört migrationen.** Fram till dess visar appen "Profilbilden kunde inte sparas".

## Du behöver köra
1. **Migrationen** (bucketen `avatars` och policyerna):
   ```
   npx supabase db push --remote
   npm run db:verify
   ```
   Den enda nya migrationen ska vara `20261215200000_avatars.sql`. I `db:verify` ska varningen "profilbilder: INTE KONTROLLERAT" då vara ersatt av åtta gröna rader som börjar med "profilbilder:".
2. **Funktionen `delete-account`**, så att bilden tas bort när ett konto raderas:
   ```
   npx supabase functions deploy delete-account --remote=<ref> --yes
   ```

## Vad som gjordes
- **Ingångar:** avataren på Profil och raden **Profilbild** (med liten avatar) i Inställningar → Konto.
- **Menyn:** Ta foto, Välj från bilder och, när en egen bild finns, Ta bort bild i rött. Systemets action sheet på iOS, en dialog på Android.
- **Gäst:** inloggningssteget öppnas med raden "Du behöver ett konto för att ha en profilbild.", sedan menyn.
- **Bilden:** systemets beskärare 1:1, sedan 512 × 512 JPEG med kvalitet 0,8. Bilden ritas om från pixlarna, så EXIF och plats följer inte med.
- **Sparas:** bilden syns direkt i alla egna avatarer med en svag laddningsindikator. Går det fel kommer den gamla tillbaka med en snackbar.
- **Gamla filer** tas bort när en ny bild sparas och när man väljer Ta bort bild.
- **Kameran:** frågan kommer först vid Ta foto. Har man nekat tidigare visas en förklaring med "Öppna Inställningar".
- **Nya paket:** `expo-image-picker`, `expo-image-manipulator` och `expo-file-system`.
- **Dokument:** wireframes.md, designsystem.md, design.md och fas05-datamodell.md.

## Visning
Hem-toppen, Profil, Profildetalj, kuratorchippet och raderna i Följer använder alla `Avatar` med `avatar_url`, och färgen ligger bakom medan bilden laddar. Jag har läst koden för alla fem, men bara sett en bild på Profil.

## Kontroller
- tsc, Metro, `db:verify` och `feed:verify` är gröna. **De nya lagringskontrollerna i `db:verify` har inte körts**, eftersom bucketen saknas.
- **Policyerna** provade jag i en lokal Postgres med en förenklad kopia av Supabase lagringstabeller. Elva fall stämde, bland annat att skrivning i en annans mapp, som gäst och utan inloggning stoppas.
- **Simulator (iOS, mörkt tema)** med ett tillfälligt testkonto, som är borttaget: bearbetningen, direktvisningen, felet med återställning och snackbar, menyn och raden i Inställningar.

## Beslut jag tog själv
- **Bilder kräver ingen behörighet:** systemets bildväljare ger appen bara den bild man väljer. Därför kommer ingen fråga, och inget nekat läge, för Välj från bilder. Texten finns i `app.json` ändå.
- **Raden i Inställningar** visas bara för riktiga konton, som Publik profil och Användarnamn. En gäst når inloggningen via avataren på Profil.
- **Bucketen** tar bara emot JPEG på högst 1 MB.
- **Bild som inte går att hämta:** `Avatar` visar färg och initial i stället för en tom cirkel.

## Avvikelser
- **"Alla får läsa"** gäller bilden via dess adress. Att lista filer går bara i den egna mappen, annars kan vem som helst räkna upp användarnas id:n.
- **`delete-account` är ändrad** utan att det stod i briefen. Annars ligger bilden kvar publikt när kontot är raderat.

## Oklart
- **Inte provat:** en lyckad uppladdning, Ta bort bild, kameran, bildväljaren med beskäraren, inloggningen från gäst till meny, Android och ljust tema.
- **Behörighetstexterna** på svenska syns först i ett eget bygge. Expo Go visar sina egna.
- **Utanför uppgiften:** `ProfileCard` ("Fler i din stil") visar personer med neutral initial och därför inte den egna bilden. Så var det redan efter brief 123.

## Testlista för Daniel
Efter migrationen, inloggad:
1. **Välj från bilder:** tryck på avataren på Profil, välj och beskär. Bilden syns direkt och finns kvar efter omstart.
2. **Alla ställen:** Hem-toppen, Profil och Inställningar → Konto. Med publik profil även Profildetalj, kuratorchippet och Följer, från ett annat konto.
3. **Ta foto:** frågan om kameran kommer först nu. Neka, försök igen: förklaringen med "Öppna Inställningar" visas.
4. **Byt bild:** den nya visas, inte den gamla.
5. **Ta bort bild:** färg och initial kommer tillbaka.
6. **Flygplansläge:** välj en bild. Den gamla kommer tillbaka med "Profilbilden kunde inte sparas".
7. **Gäst:** tryck på avataren, logga in. Menyn öppnas efteråt.
8. **Radera konto** (testkonto, efter att funktionen är publicerad): mappen i bucketen `avatars` ska vara tom.
