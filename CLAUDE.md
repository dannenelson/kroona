# CLAUDE.md — Kroona

Kort kontextfil för Claude Code. Håll den under ~100 rader. Detaljer ligger i `docs/`, inte här.

## Projektet
Kroona är en svensk e-handelsupptäcktsapp (mode + heminredning). Vi bygger **Fas 0**: ett kuraterat demo med 56 dummyprodukter för pilotpartners. Ingen backend, tracking eller provision. Fullständig spec ligger utanför repot — fråga hellre än att anta.

## Läs först (källa till sanning)
- `docs/plan.md` — vad som är aktivt nu, näst och senare. Bygg bara det som står under **Nu/Näst**.
- `docs/produkt.md` — vad Kroona är och vilka beslut som är låsta.
- `docs/design.md` — tokens (färg, typ, spacing, radie, glas, rörelse) och komponentkontrakt. **Alla visuella värden kommer härifrån.**
- `docs/process.md` — hur vi arbetar (flöde, granskning, briefmall).
- `docs/fas05-datamodell.md` — datamodellen i Supabase (Fas 0.5): tabeller, vem som får ändra vad, inläsning av produktfil, klick och köp. Läs före allt databasarbete.
- `docs/foretagsportal-ia.md` — företagsportalen (Fas 1). Byggs inte nu.
- `docs/designsystem.md` — komponentkatalog (korttaxonomi, SectionHeader, TopBar, FilterPills). Dess färg-, typsnitts- och spacingavsnitt är ersatta av `design.md`.

## Tech-stack
- React Native + Expo (SDK 58), Expo Router, TypeScript. Node 24 (`.nvmrc`, kör `nvm use` först). Test i utvecklingsversionen (`expo-dev-client`, `npm start`) när den är installerad på telefonen; Expo Go med `npm run start:go` så länge den behövs (brief 146).
- Expo-paket: `npx expo install <paket>`. Övrigt: `npm install <paket>`. `npm ci` ska gå igenom utan flaggor (EAS kör det).
- **Bygge och OTA (brief 146):** EAS-projekt `@dannenelson/kroona`, profilerna `development` och `production` i `eas.json`, `runtimeVersion` med policyn `appVersion`. **Höj `version` i `app.json` varje gång ett paket med inbyggd kod eller inbyggda inställningar (plugin, `app.json`) ändras.** Annars kan en OTA nå ett bygge som saknar koden, och appen kan krascha. Starta inga byggen, skicka inget till Apple och publicera ingen OTA utan Daniel.
- Använd skills för Expo, React Native och Supabase när de finns installerade.

## Regler för kod
- **Inga hårdkodade hex, fontstorlekar eller spacing-siffror** i komponenter eller skärmar. Värden kommer från temat enligt `docs/design.md`.
- Layout med `gap`, inte `marginRight`/`marginBottom` på enskilda kort.
- Delad komponent först när den används på 2+ skärmar och har en tydlig roll.
- **Koden har ännu gamla värden** (`#0f0f0e`, Google Sans Flex i `constants/`). Migreringen till `theme/` är ett eget steg i planen. Gör den inte på eget initiativ.

## Navigation och felsökning
- Roten är react-native-screen-transitions `BlankStack`, inte Expo Routers native stack. Nya detaljskärmar behöver egna transition-options (se `components/product/productTransition.ts`). Reanimated 4 är installerat (krävs av biblioteket).
- **Patch:** `react-native-screen-transitions` är patchad med patch-package (`patches/react-native-screen-transitions+4.2.0.patch`, körs via `postinstall`). Patchen lägger till distansbaserad stängning (vertikalt) och tidigare aktivering av drag nedåt (45°-regel), som läser `motion.dismissMinDistance`/`dismissCancelVelocity`/`dismissActivationDistance` via `installDismissThresholds()`. Vid uppgradering av biblioteket: gör om eller ta bort patchen.
- Tillfällig felsökningskod (autotryck, loggning) får aldrig committas. Undantag: kod märkt `TEMP-DEBUG-GEST` bakom `__DEV__` (gestdiagnos, slås på från dev-sidan), som tas bort när felet är hittat.
- Döda aldrig Daniels Expo-server (ingen `pkill -f 'expo start'`). Kör egna tester på en egen port och stäng bara din egen process.

## Scope — bygg INTE i Fas 0
Undantag: stegen i Fas 0.5 i `docs/plan.md` (Supabase-databas, inloggning, produktfil, tracking mot testbutik) byggs när en brief uttryckligen ber om det, enligt `docs/fas05-datamodell.md`.
Backend-databas, riktig tracking/attribution, provisionslogik, återförsäljardashboard, aktiva push-notiser. Hör de till Fas 1+? Flagga och stanna.

## Säkerhet
Anthropic-nyckeln ligger bara som secret i Supabase (Edge Function `claude-proxy`, brief 76). Appen har bara `EXPO_PUBLIC_SUPABASE_URL` och `EXPO_PUBLIC_SUPABASE_ANON_KEY` i `.env` (se `.env.example`). Committa aldrig `.env`.

## Git
Committa efter varje verifierad ändring (tsc/Metro-check godkänd). Pusha efter varje commit.

## Arbetssätt
- Inventera befintliga filer innan nytt byggarbete. Skriv inte över eller duplicera.
- Plan Mode för icke-triviala ändringar: presentera plan innan kod.
- Fullständig filkod vid leverans, inte utsnitt.
- Kort rapport efter varje runda: vad som gjordes, vilka beslut du tog själv, vad som är oklart.
- Upptäcker du något utanför uppgiften: nämn det sist i svaret, bygg det inte.
