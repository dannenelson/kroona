# Brief 132: inga blinkningar: lightboxens stängning och färgbyte i mörkt tema

*Från Claude (UX-tråden), 2026-12-15. Daniels test av brief 131 på enheten.*

## Bugg 1: blink när lightboxen stängs efter zoom
- **Vad:** zooma in på en bild i lightboxen och dra sedan för att stänga. Bilden flyger tillbaka till karusellen som den ska, men någon bild blinkar eller laddas om, och bakgrunden verkar blinka till.
- **Förväntat:** ingen blinkning. Bilden i karusellen ska redan finnas och visas direkt när flygningen landar.
- **Troliga orsaker att kontrollera:**
  - karusellen eller bilden monteras om när lightboxen stängs,
  - `expo-image` byter källa, till exempel från tumnagel till original eller tvärtom, eller saknar `cachePolicy` och `recyclingKey`,
  - originalet visas i lightboxen men karusellen visar en annan storlek,
  - flygbilden döljs innan målbilden har ritats.

  Skriv i rapporten vad orsaken var.

## Bugg 2: ljus blink vid färgbyte i mörkt tema
- **Vad:** på Produktdetalj i mörkt tema blinkar en ljus bakgrund vid varje tryck på en annan färgvariant.
- Brief 117 del 3 tog bort ett vitt blink här. Ta reda på om det är samma fel som kommit tillbaka eller ett nytt, och vilken commit som orsakade det.

## Regel (Daniel): aldrig vitt längst bak i mörkt tema
Gå igenom hela appen så att ingen yta kan visa vitt eller ljust bakom innehållet när mörkt tema är aktivt:
- rotvyns bakgrund,
- navigationens tema och stackarnas `contentStyle`,
- skärmövergångarnas bakgrund,
- modaler och sheets,
- `expo-image`s platshållare och övergångar,
- WebView och webbläsaren i appen, där det går,
- appens bakgrundsfärg i `app.json` (`backgroundColor`, `userInterfaceStyle` och splash),
- systemets bakgrund, via `expo-system-ui`.

Allt ska följa `colors.bg` för aktivt tema. Skriv i rapporten vilka ställen som var ljusa och vad som ändrades.

## Inte
- Ändra inte lightboxens flygning eller färgradens utseende.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.
- Testlista för Daniel: zooma och stäng lightboxen flera gånger, byt färg snabbt i mörkt tema, och öppna och stäng sheets och modaler i mörkt tema.

Rapport: `docs/briefs/132-rapport.md`.
