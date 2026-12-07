# 110 – Uppföljning av storlek: tal på kläder och bokstäver i Hem

Uppföljning av brief 109 (se `docs/briefs/109-rapport.md`). **Beslut (Daniel, 2026-12-07):**

1. **Tal i Mode › Kläder är Storlek.** Jeans (32, W32, W32/L34) och plagg med EU-storlekar (34–56) räknas som `apparel`. De sorteras **efter** bokstavsstorlekarna (XS → XXL), stigande. W/L-par sorteras på midja, sedan längd, och visas som "W32 L34".
2. **Bokstavsstorlekar i Hem räknas som Storlek** (S, M, L på textil, dekor m.m.). Filtret Storlek visas i Hem när listan har minst två värden, som övriga filter; ordningen Storlek före Mått står kvar.

Committa och pusha när tsc, Metro, db:verify och feed:verify är gröna. Migrationen får pushas till Kroona-projektet när den är provkörd i en transaktion som rullats tillbaka (Daniel har godkänt det, samma villkor som brief 109). Rapport i `docs/briefs/110-rapport.md`.

## Ändringar

- Tolkningen (triggern från brief 109): lägg till reglerna ovan och kör om tolkningen på befintliga varianter.
- Sorteringen av Storlek blir: bokstäver (XXS → XXXL) → tal stigande → W/L → skor → One size. Skor ligger bara i Skor, så i praktiken blandas de sällan med klädtal.
- Utöka kontrollerna i `scripts/verify-sizes.ts` med jeans- och EU-exempel och en bokstavsstorlek på en hemprodukt.
- Rapportera hur många varianter som bytte typ.

## Dokument

- `docs/fas05-datamodell.md` och `docs/design.md` §8n: reglerna och sorteringen.

## Gör inte

- Inga andra ändringar i filtren.
