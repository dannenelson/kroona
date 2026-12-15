# Rapport brief 127: Sparat och Följer, spara i en samling, Hitta fler, Visa alla, ⋯ och info

*Claude Code, 2026-12-15.*

## Vad som gjordes
1. **Spara i en samling:** ett tryck på en samling eller önskelista sparar, stänger och visar "Sparad i **<namn>** · Ändra". Ändra öppnar flerval. Ligger produkten redan i en samling eller önskelista öppnas flerval direkt.
2. **Hitta fler:** pill i hero på egna samlingar och önskelistor med innehåll. Den öppnar "Mer som <namn>" (`app/more-like/[id].tsx`).
3. **Följer:** de tre senast följda per typ. "Visa alla (N)" öppnar en listvy per typ (`app/following/[type].tsx`).
4. **⋯ och långt tryck** på allt man följer: Sluta följa <namn>, Dela (platshållare).
5. **Butiker** har en egen sektion.
6. **Info-knapp** till höger om flikarna, med sheeten "Samlingar och önskelistor".

Dokument: `wireframes.md`, `ia-karta.md`, `designsystem.md`, `design.md`.

## Orsaken till punkt 5
Följningen sparades rätt i databasen (`follows`, typ `store`) och lästes in i appen. Men Sparat → Följer tog bara med företag av typen `brand` (`r.retailerType === 'brand'` i `saved.tsx`). Butiker och andrahandstjänster kastades utan att synas någonstans. Nu delar `lib/following.ts` upp det man följer per typ.

En organisation har en enda typ i databasen och följs som den, så den visas en gång. Är ett varumärke följt både direkt och via sin varumärkessamling blir det en rad, och Sluta följa tar bort båda. I dag finns ingen butik som också äger ett varumärke.

## Hur "Mer som" väljer produkter
- Appen skickar samlingens produkter till listmotorn i ett nytt urval, `like_products`.
- **Med:** produkter i samma kategori som någon av dem (även nivåerna under), **eller** från samma varumärke.
- **Inte med:** produkterna som redan ligger i samlingen.
- **Ordning (Rekommenderat):** samma kategori och varumärke först, sedan samma kategori, sedan samma varumärke. Inom varje grupp gäller katalogens ordning.
- Exempel: lampa, högtalare och fåtölj ger 54 produkter, hörlurar från samma märke först.

## Databasen
**En migration är inlagd i Supabase-projektet Kroona (produktion):** `20261215120000_list_engine_more_like.sql`. Briefen nämnde ingen migration, men listmotorn kunde inte ta flera kategorier och varumärken. Den ändrar bara funktionen `private.lp_select`. Före inläggningen jämförde jag åtta befintliga urval i en transaktion som rullades tillbaka, och svaren var oförändrade.

## Kontroller
- `npx tsc --noEmit`: OK.
- Metro (`npx expo export --platform ios`): OK.
- `npm run db:verify`: alla kontroller gick igenom, med fyra nya för den här briefen (`scripts/verify-following.ts`).
- `npm run feed:verify`: alla kontroller gick igenom.
- Simulator (iPhone 17, mörkt läge), i en tillfällig kopia med påhittade listor och följningar: Följer, Visa alla för samlingar, info-sheeten, Hitta fler, Mer som, båda lägena i Spara i … och snackbaren ser rätt ut.

## Beslut jag tog själv
- **"Samma kategorier och från samma varumärken" tolkas som eller.** Med krav på båda blir listan ofta nästan tom.
- **Listan i "Mer som" ligger fast medan den är öppen.** Sparar du en produkt därifrån i samlingen försvinner den först nästa gång du öppnar vyn, så att listan inte hoppar.
- **Listorna saknar val-cirkel i ett-val-läget.** Cirkeln betyder flerval. Sparade produkter har kvar sin.
- **Sparade produkter räknas inte som en lista** när läget väljs. En bokmärkt produkt öppnar alltså ett-val-läget.
- **Ny samling** i sheeten är oförändrad: "lades till i <namn> · Visa".
- **Andrahandstjänster** (Återbruket, Budrummet) ligger under Butiker.
- Ger "Mer som" inga träffar står det "Det finns inga fler liknande produkter just nu."

## Avvikelser
- **"Hitta fler" har glasyta**, inte Fråga AI:s fyllda yta. Den ligger på foto, och Följ har glas på samma plats.
- **Menyvalet "Öppna" är borttaget** på det man följer. Briefen anger bara Sluta följa och Dela, och tryck på raden öppnar.
- **Info-sheeten är inte låg.** Kort-sheeten har en fast höjd på två tredjedelar av skärmen, samma som "Så räknar vi". En lägre variant kräver en ändring i `Sheet`.

## Oklart
- **Inga riktiga tryck är provade.** I simulatorn öppnades vyerna och sheetarna av tillfällig kod, och valet av samling simulerades. Att produkten faktiskt sparas vid trycket, Ändra-knappen, ⋯-menyerna och långt tryck är alltså inte provade i appen.
- Ljust läge är inte kontrollerat.

## Testlista för Daniel
1. **Spara:** håll in bokmärket på en produkt som inte ligger i någon lista och tryck på en samling. Sheeten ska stängas och "Sparad i **<namn>** · Ändra" visas. Öppna samlingen: produkten ska ligga där.
2. **Ändra:** tryck på Ändra. Samlingen ska vara ikryssad, och du ska kunna välja fler utan att sheeten stängs.
3. **Redan sparad:** öppna "Spara i …" igen på samma produkt. Flerval ska visas direkt.
4. **Bokmärket:** ett vanligt tryck ska fungera som förut.
5. **Hitta fler:** öppna en samling och en önskelista. Pillen ska synas och öppna "Mer som <namn>". Prova filter och sortering, och att rubriken tonar in i toppen. En tom samling ska inte ha pillen.
6. **Butiker:** följ Homeroom från butikens sida. Den ska stå överst under Butiker i Sparat → Följer.
7. **Visa alla:** följ minst fyra av samma typ. "Visa alla (N)" ska öppna listan med den senast följda först.
8. **⋯:** prova Sluta följa och Dela på varje typ, och långt tryck på raden. Raden ska försvinna och snackbaren visas.
9. **Info:** tryck på info-ikonen på båda flikarna och läs texten.
10. **Ljust läge:** gå igenom Sparat, "Mer som" och sheetarna.
