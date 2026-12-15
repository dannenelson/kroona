# Rapport brief 130: statusfärg på snackbarens plus/minus-boll

*Claude Code, 2026-12-15.*

## Vad som gjordes
- **Lades till:** bollen är `colors.success` med vitt plus.
- **Togs bort:** bollen är `colors.danger` med vitt minus.
- Kanten, storleken och pop-animationen är oförändrade.
- Kommentaren i `components/Snackbar.tsx`, `design.md` (§8h) och `designsystem.md` (§12) är uppdaterade, med undantaget från accentfärgsregeln: färgen är status, inte varumärke.

## Kontrast, vit ikon mot bollen (gräns 3:1)
| | Mörkt tema | Ljust tema |
|---|---|---|
| `success` (plus) | `#4A9E5C`: 3,31:1 | `#2F7D43`: 5,08:1 |
| `danger` (minus) | **`#FF6159`: 2,96:1, under gränsen** | `#C8231A`: 5,66:1 |

**Förslag:** `#F5554D` ger 3,34:1 mot vitt. Tokenen är inte ändrad.
- Byts hela `danger` i mörkt tema ändras även notispricken, feltexter och destruktiva val. De klarar fortfarande AA: ungefär 5,4:1 mot `bg` och 4,8:1 mot `surface` (i dag 6,1 och 5,4).
- Alternativet är en egen ton bara för bollen, men då blir det två röda i mörkt tema.

Jag rekommenderar att byta hela `danger`, så att det bara finns en röd.

## Kontroller
- `npx tsc --noEmit`: OK.
- Metro (`npx expo export --platform ios`): OK.
- `npm run db:verify`: alla kontroller gick igenom.
- `npm run feed:verify`: alla kontroller gick igenom.
- Inte sett i simulator eller på telefon. Kontrasten är uträknad från färgvärdena.

## Beslut jag tog själv
- Vitt hämtas från den befintliga tokenen `overlay.onPhoto`, som är vit i båda temana. Ingen ny token.
- `design.md` §0 och kommentaren i `theme/colors.ts` sa att `success` bara används av gamla filer som ska städas. Jag rättade det, så att färgen inte tas bort av misstag.

## Avvikelser
- Inga.

## Oklart
- Inget.

## Testlista för Daniel
1. **Spara en produkt:** grön boll med vitt plus.
2. **Ta bort den ur sparade produkter:** röd boll med vitt minus.
3. Gör båda i mörkt och ljust läge. Titta extra på minuset i mörkt läge.

## Tillägg 2026-12-15: `danger` i mörkt tema bytt
Daniel godkände bytet från `#FF6159` till `#F5554D`. Tabellen ovan visar läget före bytet. Nu är vitt minus 3,34:1, och alla fyra kombinationerna klarar 3:1.

- I koden används `danger` bara av snackbarens minusmärke, snackbarens felikon och notispricken. Inga feltexter eller destruktiva val använder den i dag, till skillnad från vad förslaget ovan antydde.
- Mot `surfaceRaised` är den 4,1:1. Det räcker för felikonen (3:1), men inte för brödtext (4,5:1). Det står i `design.md`.
- tsc och Metro: OK efter bytet.
