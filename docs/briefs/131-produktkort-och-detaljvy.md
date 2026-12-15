# Brief 131: produktkort och Produktdetalj: lightbox, Liknande, Från-pris, mellanslag och färgnamn

*Från Claude (UX-tråden), 2026-12-15. Beslut: Daniel, 2026-12-15.*

## 1. Lightbox: stäng tillbaka till bilden
- När man drar för att stänga lightboxen ska bilden flyga tillbaka till sin plats i bildkarusellen på Produktdetalj. Den krymper och flyttar sig till miniatyrens position och form (hörnradie), som i Bilder och Instagram. I dag tonar den ut i dragets riktning.
- Släpper man innan gränsen för att stänga fjädrar bilden tillbaka till helskärm, som i dag.
- Om lightboxen har bläddrats till en annan bild ska stängningen landa på den bilden. Karusellen på Produktdetalj ska stå på samma bild när lightboxen stängs.
- Med Minska rörelse stängs lightboxen med en enkel toning.

## 2. Liknande som egen listvy
- **Visa liknande** (kontextmenyn, och menyn på produkter som inte säljs längre) öppnar en egen listvy, **"Liknande <produktnamn>"**. Den ersätter dagens beteende, där Produktdetalj öppnas och skrollas ner.
- Listvyn har samma skärm som **"Mer som <namn>"** (brief 127): listmotorn, filter, sortering, sticky tillbaka och rubrik. Urvalet är samma som sektionen Liknande på Produktdetalj, men med hela listan.
- **Produktdetalj, sektionen Liknande:** får länken **"Visa fler"** till höger om rubriken. Använd samma komponent och stil som "Visa fler" på hyllorna i Hem och Hitta. Länken leder till samma listvy. Sektionen själv ligger kvar.
- Uppdatera ia-karta.md och wireframes.md.

## 3. "Från" bara när priserna skiljer sig
- "Från" visas före priset **bara när produktens aktiva erbjudanden har olika priser**, nya eller begagnade. Finns bara ett erbjudande, eller har alla samma pris, visas inget "Från".
- Regeln gäller överallt där priset visas med "Från": produktkort i alla storlekar, hyllor och Produktdetalj.
- Ta reda på varför "Från" visas alltid i dag och skriv orsaken i rapporten. Om priset räknas i listmotorn eller i en vy, skriv även hur antalet olika priser når appen.
- Om regeln kräver en databasändring: **skriv migrationen men kör den inte.** Daniel kör den själv. Skriv kommandot i rapporten.

## 4. Mellanslag före rabatterat pris (bugg)
- När priset är nedsatt och det ordinarie priset står överstruket ligger ett extra mellanslag före det nya priset. Ta bort det.
- Kontrollera alla ställen som visar nedsatt pris: kort, Produktdetalj och butikskortet.

## 5. Färgnamn
- Ovanför färgrutorna på Produktdetalj står **"Färg · <namn>"**. `label` för "Färg" i `textSecondary`, namnet i `textPrimary`.
- Namnet byts när man väljer en annan färg. Med en enda färg visas raden ändå, men utan rutor om det är dagens beteende.
- Varje färgruta får `accessibilityLabel` med färgnamnet.
- **Data:** ta reda på var färgnamnet finns, till exempel i flödet, i modellen eller i variantens titel. Exempel: Zara-stolen med fyra färger. Saknas namnet för någon variant, visa bara "Färg" utan namn och skriv i rapporten vilka produkter och källor det gäller. Hitta inte på namn ur färgvärden.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.
- I rapporten:
  - orsaken till 3 och till 4,
  - var färgnamnen kommer ifrån,
  - en testlista för Daniel.

Rapport: `docs/briefs/131-rapport.md`.
