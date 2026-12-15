# Brief 130: snackbarens plus/minus-boll får statusfärg

*Från Claude (UX-tråden), 2026-12-15. Beslut: Daniel, 2026-12-15.*

## Problem
Bollen på miniatyren i snackbaren, plus för "lades till" och minus för "togs bort" (brief 71), har samma inverterade yta i båda fallen. Skillnaden är svår att se.

## Gör
- **Lades till (`badge: 'add'`):** bollens bakgrund i `colors.success` och plus i vitt.
- **Togs bort (`badge: 'remove'`):** bollens bakgrund i `colors.danger` och minus i vitt.
- Kanten mot miniatyren (`borderColor: surface`), storleken och pop-animationen ändras inte. Plus och minus står kvar, så att färgen inte är enda signalen (tillgänglighet).
- Kontrollera kontrasten för vit ikon mot `success` och `danger` i båda temana. Om någon kombination hamnar under 3:1, skriv det i rapporten och föreslå en ton. Byt inte token själv.
- Uppdatera kommentaren i `components/Snackbar.tsx`, design.md (snackbaren) och designsystem.md (Snackbar). Notera där att statusfärg på bollen är ett uttalat undantag från regeln om ingen accentfärg: den är status, inte varumärke.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.

Rapport: `docs/briefs/130-rapport.md`.
