# 85 – Sparat: luft, namn på fliken och Sparade produkter (Fas 0)

Efter Daniels test på enheten (2026-12-01). En del. Committa och pusha när tsc och Metro är gröna.

## Inventera först (kort)

1. Avståndet mellan text-flikarna (understrykningen) och raden Sparade produkter i Sparat.
2. Hur vyväljaren (rader/kort) påverkar raden Sparade produkter.
3. Var namnet "Mina samlingar" finns (flik, tillgänglighetsetiketter, Profil, dokument).

## Ändringar

- **Luft:** avståndet från flikarnas understrykning till raden Sparade produkter blir **`spacing.xl` 24** (raden kommer för nära strecket idag). Som token.
- **Sparade produkter påverkas inte av vyväljaren:** raden ser alltid likadan ut, som raden i listvyn (thumb 56 med bokmärke, titel och "N produkter"), oavsett om samlingarna visas som rader eller kort. Vyväljaren styr bara listan under Samlingar | Önskelistor.
- **Fliken byter namn:** "Mina samlingar" → **"Mina listor"**, eftersom fliken innehåller Sparade produkter, samlingar och önskelistor. Flikarna blir **Mina listor | Följer**. Byt överallt namnet syftar på fliken (även raden "Mina samlingar" på Profil, som öppnar fliken). Ord som syftar på samlingar som typ ändras inte.

## Verifiering

- tsc och Metro gröna.
- Växla rader/kort: Sparade produkter står still och har samma storlek.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `docs/design.md` §8i, `docs/designsystem.md` §13 och §15, `docs/wireframes.md` §8 och §9: "Mina listor", avståndet och regeln om Sparade produkter.
