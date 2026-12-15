# Brief 134: ändra visningsnamn

*Från Claude (UX-tråden), 2026-12-15. Daniel, 2026-12-15: användaren ska kunna ändra sitt visningsnamn. Rapport 123: `profiles.name` fylls i vid inloggning (Apple-namn eller delen före @) men går inte att ändra i appen.*

## Gör
1. **Ny rad "Visningsnamn"** i Inställningar → Konto, direkt ovanför Användarnamn. Raden visar nuvarande namn som värde. Använd samma radtyp som Användarnamn.
2. **Redigeringssteget** ska ha samma mönster och komponent som för användarnamnet (`makeHandleEditStep` eller motsvarande delat steg):
   - Rubrik: **Visningsnamn**
   - Hjälptext: "Visas på din profil och dina publika samlingar. Det kan vara ditt namn, ett smeknamn eller något du hittar på."
   - Fältet är förifyllt och har autoCapitalize `words`.
   - **Regler:**
     - Längden ska vara 1–40 tecken efter att mellanslag i början och slutet tagits bort.
     - Flera mellanslag i rad blir ett.
     - Tomt går inte att spara. Spara är inaktiv, och "Visningsnamnet kan inte vara tomt" visas om man försöker.
     - Inga krav på unikhet, och alla bokstäver och emoji är tillåtna.
   - Spara uppdaterar `profiles.name` och invaliderar de frågor som visar namnet. Snackbaren säger "Visningsnamnet är ändrat".
3. **Profil** (`app/me.tsx`): ett tryck på namnet öppnar samma redigeringssteg. Visa ingen extra ikon.
4. **Följer med:** avatarens initial (brief 123) uppdateras direkt, och färgen ändras inte eftersom den kommer från id:t. Namnet uppdateras i Hem-hälsningen, på Profil, på Profildetalj och på publika samlingar ("… av <namn>").
5. **Vem:** bara riktiga konton, som Användarnamn. Gäster ser inte raden.
6. **Databas:**
   - Kontrollera att RLS låter användaren uppdatera bara sitt eget `name`.
   - Lägg en kontroll i databasen som speglar reglerna: längd 1–40 efter trim.
   - Om det kräver en migration: skriv den men kör den inte. Daniel kör den själv, ett kommando per rad i rapporten.
   - Lägg till kontroller i db:verify:
     - eget namn kan ändras,
     - en annans namn kan inte ändras,
     - tomt eller för långt nekas.

## Inte
- Ingen moderering av namn. Den ingår i punkten om moderering i plan.md; lägg till "och visningsnamn" där.
- Användarnamnet (handle) ändras inte.

## Docs
- Uppdatera wireframes.md (Inställningar → Konto, Profil) och fas05-datamodell.md (regeln för `name`).

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.
- Testlista för Daniel.

Rapport: `docs/briefs/134-rapport.md`.
