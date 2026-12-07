# 108 – Kategorivyn: underkategorier som bildkort (designpunkt 1)

Designpunkt 1 i `docs/plan.md` (Designtråden). **Beslut (Daniel, 2026-12-07):** nivå 2 visas som en rad bildkort överst i Kategorivyn och öppnar sin egen Kategorivy; nivå 3 är snabbval i filterraden, som idag. Navigering (kort) och filter (pillar) ser alltså olika ut, och regeln att text-flikar inte filtrerar står kvar. Text-flikar används inte här. Committa och pusha när tsc och Metro är gröna. Rapport i `docs/briefs/108-rapport.md`.

## Inventera först (kort, i rapporten)

1. Kategoriträdet i datan: nivåer, hur barn hämtas, om kategorier har egen bild, och hur många barn nivå 1 har (t.ex. Kläder).
2. `app/category/[id].tsx`: vad Kategorivyn visar idag för en nivå 1 och en nivå 2-kategori, och hur snabbvalen för nivå 3 tas fram.
3. Kategorikorten i Hitta och Alla kategorier (`EditorialCard` i härlett format, `findCards`).

## Ändringar

**Kategorivy för en kategori med underkategorier i nästa nivå** (t.ex. Kläder, Möbler):
- Under rubriken (och "Fråga AI") en **rad bildkort**, en per underkategori, som skrollar i sidled. Samma kort som kategorikorten i Hitta (stående, text på bilden, samma mått och radie), börjar vid skärmmarginalen och skrollar ut till kanten, `findCards`-gap.
- Bilden: kategorins egen bild om den finns, annars bilden på den mest populära produkten i underkategorin (stabilt, inte slumpat).
- Bara underkategorier som har produkter visas. Ordning som i datan (annars svensk A–Ö).
- Under raden: filterraden, resultatraden och **alla produkter i kategorin** som idag. Snabbval här: Begagnat, Nedsatt, I lager och vanligaste märkena (inte nivå 3).
- Tryck på ett kort öppnar **Kategorivyn för underkategorin**, med samma övergång som när man öppnar Kategorivyn från Hitta.

**Kategorivy för en kategori utan underkategorier med egna barn i nästa nivå** (t.ex. Ytterkläder): som idag, ingen kortrad, nivå 3 som snabbval först i filterraden (spec-forslag F1).

- Avståndet mellan kortraden och filterraden: `spacing.xl` 24 (som ovanför filterraden i övrigt). Som token.
- En rubrik över kortraden behövs inte.

## Verifiering

- tsc och Metro gröna.
- Kläder och Möbler: kortraden syns, alla produkter under; tryck på ett kort öppnar underkategorin med nivå 3-snabbval; tillbaka går till nivå 1.
- En kategori utan barn: ingen kortrad.
- Daniel testar på enheten i ljust och mörkt läge.

## Dokument

- `docs/plan.md`: bocka designpunkt 1.
- `docs/wireframes.md` §10 (Per skärm: Kategorivy) och §7 (Kategorier).
- `docs/design.md` §8l (Kategorivy).
- `docs/spec-forslag.md` F1 punkt 1 och 3: "Två nivåer i UI" blir: kategorikort → Kategorivy (nivå 1, med nivå 2 som bildkort) → Kategorivy (nivå 2, med nivå 3 som snabbval). Lägg till att text-flikar inte används för nivåer.

## Gör inte

- Rör inte de andra designpunkterna (3, 4, 5, 8).
- Ändra inte Hitta eller Alla kategorier.
