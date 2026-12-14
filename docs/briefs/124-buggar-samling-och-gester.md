# Brief 124: buggar i Samling (parallax, skroll) och gestanimationer

*Från Claude (UX-tråden), 2026-12-14. Daniels test på enheten samma dag. Felsök först och laga sedan.*

## Bugg 1: Samling, trasig parallax
- **Vad:** På Samling (`app/collection/[id].tsx`) fungerar inte parallaxen i heron. Vid skroll syns hero-bilden bakom allt innehåll under hero-ytan, i stället för att stanna i heron och försvinna bakom listan.
- **Förväntat:** som tidigare, och som Profildetalj och Partner. Heron rör sig med parallax och täcks sedan av innehållet. Bilden får aldrig ligga synlig bakom listan.

## Bugg 2: Samling, det går inte att skrolla upp igen
- **Vad:** Skrolla ner i rutnätet på en samling och försök sedan skrolla upp. Det går inte. Gesten tolkas i stället som "minimera/gå tillbaka" (sidans dra-ner-för-att-stänga).
- **Förväntat:** Stängningsgesten får bara ta över när listan står högst upp (offset 0). Annars ska ett drag nedåt skrolla listan uppåt.
- Troligen hänger detta ihop med bugg 1, till exempel att skrollpositionen eller `transitionAware` inte längre når skärmövergången. Kontrollera det.

## Bugg 3: animationen följer inte gesten (svår att återskapa)
- **Vad:** Ibland går det att minimera eller gå tillbaka, men ingenting händer på skärmen under rörelsen. När gesten släpps byter vyn direkt.
- **Sett på:** nya varumärkessidor utan ägare (brief 112, `app/partner/[id].tsx`).
- **Gör:** jämför hur Partner för varumärken utan ägare kopplar skroll och skärmövergång med Partner för ägda varumärken och med Samling. Hittar du en skillnad som förklarar beteendet, laga den. Hittar du ingen, skriv i rapporten vad du kontrollerat. Gissa inte fram en fix.

## Gör
1. **Hitta när buggarna kom in.** Kandidater är brief 111 (ändrade Samling och `ProductList`), 112 (Partner utan ägare), 119–123 och listbytet i brief 95.
   - Använd `git log` och diffar för Samling, `ProductList`, `FilteredProducts` och skärmövergångarna.
   - Använd gärna `git bisect` mot en build om det går.
   - Skriv i rapporten vilken commit som orsakade felet.
2. **Laga orsaken, inte symptomet.** Lägg inte till specialfall bara för Samling, om felet sitter i en delad komponent.
3. **Kontrollera samma mönster** på de andra skärmarna med hero och stängningsgest: Profildetalj, Partner (med och utan ägare), Område och Kategorivy. Ta med i rapporten vilka som fungerar och vilka du lagade.

## Inte
- Ändra inte utseendet eller parallaxens känsla.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.
- Gesterna går inte att testa automatiskt. Skriv därför en kort testlista för Daniel i rapporten: vad han ska göra på vilken skärm och vad som ska hända.

Rapport: `docs/briefs/124-rapport.md`.
