# Brief 123: personavatarer med färg och initial

*Från Claude (UX-tråden), 2026-12-14. Beslut: Daniel, 2026-12-14 (variant E på canvasen "Avatarer – ljust/mörkt").*

## Beslut
- En person utan egen bild får en **genererad avatar**: en platt, dämpad färg med **en** initial i vitt.
- Initialen tas från visningsnamnet. Användaren väljer själv om det är riktigt namn, smeknamn eller påhittat, och därför blir det en initial, inte två.
- Färgen väljs från **användarens id**, inte från namnet. Den ska inte ändras när någon byter visningsnamn.
- Ordningen är: egen bild (`profiles.avatar_url`) → genererad avatar → gäst utan namn, som får dagens neutrala personikon.
- Ingen Gravatar. Den kan senare bli ett frivilligt val, "Hämta från Gravatar", som inte ingår här.

## Gör
1. **Palett** som tokens i temat, till exempel `avatarPalette`. Samma värden i båda temana. Alla klarar vit text (AA för stor text).
   `#5B7FA6` `#628E6E` `#B07A5A` `#8A6FA8` `#9E7C46` `#548C8C` `#A8687A` `#7A8794`
2. **Val av färg:** gör en enkel, stabil hash av användarens id (t.ex. FNV-1a eller summan av teckenkoderna) modulo 8. Lägg den i en liten funktion som testas: samma id ska alltid ge samma färg.
3. **`Avatar`:**
   - Lägg till props för id och bild, så att komponenten själv väljer bild, färg eller ikon enligt ordningen ovan.
   - Initialen ritas i vitt med vikten 600 och samma storlekssteg som i dag.
   - Initialen är första bokstaven i visningsnamnet, med versal. Faller tillbaka på handle, och sist på personikonen. Hoppa över tecken som inte är bokstäver eller siffror, som "@" eller emoji, och ta första giltiga tecknet.
   - Bilden visas med `expo-image` och har färgen som bakgrund medan den laddar.
4. **Gäller bara personer:** Hem-toppen, Profil, Profildetalj, Sparat och kuratorchippet (20). Varumärkens och butikers avatarer (`BrandLogo` och liknande) ändras inte, de är neutrala.
5. **Docs:**
   - designsystem.md, avsnittet om Avatar: ordningen, paletten och regeln om färg från id.
   - design.md: paletten. Notera att den är det enda stället med färg utanför innehållet, med motiveringen "användare är innehåll".

## Inte
- Ingen uppladdning av egen bild i den här briefen. Den blir en egen brief.
- Ingen Gravatar.
- Rör inte varumärkesavatarer.
- Ändra inte storlekar.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna, och ett enhetstest för färgvalet.
- I rapporten:
  - Vilka skärmar som fick den nya avataren.
  - Var visningsnamnet kommer ifrån i dag (vilket fält) och om användaren redan kan ändra det i Inställningar. Bygg inget nytt där, rapportera bara.

Rapport: `docs/briefs/123-rapport.md`.
