# Brief 135: Profil blir en panel från vänster

*Från Claude (UX-tråden), 2026-12-15. Beslut: Daniel, 2026-12-15. Canvas: "Profilpanel – start (mörkt/ljust)" och "Profilpanel – Inställningar (mörkt)".*

## Problem
Profil (`app/me.tsx`) glider in från vänster (`slideFromLeftScreenOptions`) men har en tillbakapil som alla andra sidor. Swipen för att gå tillbaka går därför åt fel håll jämfört med resten av appen.

## Beslut
Profil blir en **panel** som kommer in från vänster, som i Spotify och LinkedIn. Navigeringen ligger alltid uppe till vänster, alltså där man öppnade panelen.

## Gör
1. **Panelen:**
   - Bredden är 85 % av skärmen (332 på en 390 bred skärm). Panelen ligger ovanpå appen, som syns nedtonad bakom (scrim).
   - Ytan är `surface` med skugga mot appen.
   - Panelen öppnas från avataren på Hem-toppen.
2. **Stäng:**
   - **Krysset (`x`) uppe till vänster**, med 44 i tryckyta. Det sitter där avataren på Hem-toppen sitter.
   - **Tryck utanför panelen**, på den nedtonade appen.
   - **Dra panelen åt vänster.** Den följer fingret och stängs efter halva vägen eller med en snabb flick. Annars fjädrar den tillbaka.
3. **Undersidor inne i panelen:**
   - **Inställningar** och dess steg (Visningsnamn, Användarnamn, Publik profil, Profilbild, Radera konto), samt **Hjälp**, öppnas inne i panelen.
   - De glider in från höger inom panelens bredd. Panelen och den nedtonade appen står kvar.
   - Undersidorna har **tillbakapil på krysset plats**, uppe till vänster, och inget kryss.
   - Tillbaka fungerar med pilen eller genom att dra från panelens vänsterkant åt höger, samma gest som i resten av appen.
   - Tryck utanför stänger hela panelen även från en undersida.
4. **Rader som leder ut i appen:** **Sparade produkter** (Samlingsdetalj) och **Mina listor** (fliken Sparat) stänger panelen och navigerar sedan i appen, som i dag. De behöver full bredd.
5. **Innehållet** är detsamma som dagens Profil: avatar 64, namn, @handle, räknarna, raderna med ikoner och chevron. Tryck på avataren och på namnet fungerar som i brief 133 och 134. Avstånd och typografi följer canvasen och tokens.
6. **Rörelse:** öppna och stäng med samma timing som skärmövergångarna. Scrimen tonas samtidigt. Med Minska rörelse används enbart toning.
7. **Tillgänglighet:**
   - Panelen är modal, så VoiceOver når inte appen bakom.
   - Krysset har etiketten "Stäng".
   - Scrimen har etiketten "Stäng panelen".
   - Fokus hamnar i panelen när den öppnas och på avataren när den stängs.
8. **Notiser ändras inte.** De är en vanlig sida som kommer in från höger.

## Teknik
Välj själv det sätt som ger panelen en egen inre stack, till exempel en transparent modal-route med en egen Stack, eller Reanimated plus Gesture Handler. Gesterna får inte krocka: i panelens rot betyder drag åt vänster stäng, och i en undersida betyder drag från vänsterkanten åt höger tillbaka. Ta bort `slideFromLeftScreenOptions` om den inte används längre.

## Docs
Uppdatera:
- `ia-karta.md` och `wireframes.md` (Profil, Inställningar),
- `design.md`: panelens mått och regeln att navigeringen sitter där man öppnade,
- `designsystem.md`, om panelen blir en delad komponent.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.
- Testlista för Daniel:
  - öppna och stäng på alla tre sätt,
  - Inställningar, tillbaka med pilen och med swipe,
  - tryck utanför från en undersida,
  - Sparade produkter och Mina listor,
  - båda teman.

Rapport: `docs/briefs/135-rapport.md`.
