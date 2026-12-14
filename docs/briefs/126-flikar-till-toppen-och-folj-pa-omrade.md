# Brief 126: tryck på aktiv flik, och Följ på Område

*Från Claude (UX-tråden), 2026-12-14. Beslut: Daniel, 2026-12-14.*

## 1. Tryck på den aktiva fliken (alla fyra: Hem, Följer, Hitta, Sparat)
- **Fliken står längre in** (till exempel en produkt öppnad från Hem): trycket går tillbaka till flikens startsida, som iOS-standard.
- **Fliken står på startsidan och är nerskrollad:** trycket skrollar mjukt till toppen.
- **Redan överst:** ingenting händer.
- Tryck på en annan flik än den aktiva fungerar som i dag.
- Gör det på ett ställe, till exempel en hook som `useScrollToTopOnTabPress(ref)` som lyssnar på `tabPress`. Använd den sedan i varje fliks startsida. På skärmar med TextTabs (Följer, Sparat) skrollar trycket den lista som visas.
- Med Minska rörelse ska skrollningen ske utan animation.
- **Kontrollera:** att sticky-toppen och rubriken landar rätt efter skrollningen.

## 2. Följ på Område: till höger om rubriken
- Flytta Följ från raden under beskrivningen till `ScreenHeader`s `action`. Det är samma plats och samma mönster som "Fråga AI" på Kategorivyn (`app/category/[id].tsx`).
- Använd samma Pill-storlek som Fråga AI (`size="filter"`) och samma tillstånd och text som i dag: Följ / Följer, `selected={followed}`.
- Ta bort `metaRow`. Beskrivningen ligger kvar under rubriken med samma luft.
- Uppdatera wireframes.md (Område) och kommentaren överst i `app/area/[id].tsx`.

## Inte
- Rör inte Kategorivyn, Samling eller Partner.
- Ändra inte stilen på Följ.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.
- Testlista för Daniel i rapporten.

Rapport: `docs/briefs/126-rapport.md`.
