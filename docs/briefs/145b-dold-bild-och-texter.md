# Brief 145b: dolda bilder går inte att nå, och texten i Publik profil

*Från Claude (designtråden), 2026-12-22. Två fynd från brief 145 (`docs/briefs/145-rapport.md`). Fas 0.5, före release.*

## Gör

### 1. En dold bild ska inte gå att öppna (ny migration och/eller Edge Function, kör inte migrationen)
I dag tas bara adressen bort när Kroona döljer en profil- eller omslagsbild. Filen ligger kvar i den publika bucketen `avatars`, så den som redan har adressen kan öppna den. Det räcker inte för olämpliga bilder.
- **Dölj:** flytta filen från `avatars` till en **privat** bucket (t.ex. `moderation`, bara service role) under samma sökväg, och spara sökvägen i den privata tabellen där det dolda redan sparas. Den publika adressen ska ge 404 efteråt.
- **Visa igen:** flytta tillbaka filen och sätt adressen igen.
- **Ägaren ser sitt original** som i dag: via en signerad adress med kort giltighetstid, bara för ägaren och Kroona-admin. Beskriv i rapporten hur.
- **Ägaren byter bilden:** den dolda filen tas bort, som när en vanlig bild byts.
- **Radera konto:** `delete-account` tar bort även filer i den privata bucketen.
- **Portalen:** visar den dolda bilden för admin via en signerad adress.
- Lägg flytten där den kan göras med service role (Edge Function som portalen anropar, eller samma väg som dölj redan använder). Säg vad du valde.
- `db:verify`: efter dölj ger den publika adressen 404; efter Visa igen fungerar den.

### 2. Rätt text i Publik profil utan godkända riktlinjer
Visa texten om riktlinjerna, med länk eller knapp till arket, i stället för nätverksfelet när växeln Publik profil inte kan slås på för att riktlinjerna inte är godkända. Gå igenom övriga ställen där publicering kan stoppas av samma skäl (bio, namn, användarnamn, bilder, publik samling) och visa samma text där.

### 3. Docs
- `fas05-datamodell.md`: bucketen `moderation` och flytten.
- `plan.md`: 145b klar.

## Verifiera
- `npx tsc --noEmit`, Metro-check, portalens bygge och `npm run db:verify` (efter att Daniel kört migrationen).
- Teststeg för Expo Go och portalen i rapporten.

## Rapport och commit
- Skriv migrationen men kör den inte. Daniel kör den själv, ett kommando per rad i rapporten. Säg om en Edge Function ska deployas, med kommandot.
- `docs/briefs/145b-rapport.md`: vad som gjordes, **egna beslut**, fynd, teststeg.
- Committa och pusha när allt är grönt. Ta med den här briefen.
