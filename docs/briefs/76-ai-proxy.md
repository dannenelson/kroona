# 76 – AI-proxy: nyckeln ut ur appen (Fas 0.5, steg A)

Fas 0.5 steg A i `docs/plan.md`. Efter det här ligger Anthropic-nyckeln bara hos Supabase, aldrig i appen. Två delar, committa per del, tsc/Metro grönt.

## Beslut bakom (Daniel, 2026-11-30)

- Tekniken ska sitta på riktigt innan vi har en riktig återförsäljare (Fas 0.5). Supabase är vald som backend, och proxyn är första steget.
- Det här steget bygger **bara proxyn**. Inga tabeller, ingen inloggning, ingen `@supabase/supabase-js` (det kommer i steg B/C).

## Inventera först (rapportera kort om något avviker)

1. `supabase/functions/claude-proxy/index.ts` finns redan men är aldrig deployad. Läs den.
2. `lib/claudeProxy.ts` anropar Anthropic direkt med `EXPO_PUBLIC_ANTHROPIC_API_KEY`. Enda anropare är `app/dialog.tsx`. Bekräfta att inget annat anropar Anthropic.
3. `.env` (ignoreras av git) innehåller bara `EXPO_PUBLIC_ANTHROPIC_API_KEY`.

## Fynd som måste åtgärdas (min genomgång av funktionen)

- Funktionen **vidarebefordrar inte `tools`**. Dialogen använder verktyget `show_products` för produktkorten, så det skulle sluta fungera via proxyn.
- Klienten får välja `model` och `max_tokens`. Det ska servern bestämma.
- Modellnamnet `claude-sonnet-5` är overifierat. Använd `claude-sonnet-5-5` och **verifiera med ett riktigt testanrop**. Fungerar det inte, välj närmaste giltiga modell och rapportera vilken och varför.
- Inga gränser på storlek.

## Del 1: Funktionen

- Servern fixerar modellen (konstant överst i filen) och ignorerar `model` från klienten.
- `max_tokens`: klientens värde klipps till högst 1024.
- Tillåt `tools` men bara om varje verktyg heter `show_products` (annars 400). Vidarebefordra `tools` till Anthropic.
- Gränser, 400 vid brott: högst 40 meddelanden, högst 60 000 tecken totalt i `messages`, högst 20 000 tecken i `system`.
- JWT-verifiering **på** (Supabase-standard). Logga aldrig innehållet i meddelandena, bara status och fel.
- Uppdatera kommentarhuvudet (ta bort "se anteckning längst ned i chatten") och skriv i stället vad som skyddar och vad som inte gör det: att vem som helst med anon-nyckeln kan anropa funktionen tills vi har inloggning och hastighetsbegränsning.

## Del 2: Klienten

- `lib/claudeProxy.ts` anropar `${EXPO_PUBLIC_SUPABASE_URL}/functions/v1/claude-proxy` med headers `Authorization: Bearer <anon>` och `apikey: <anon>`. Vanlig `fetch`, samma svarshantering som idag (text, productIds). Ta bort `anthropic-dangerous-direct-browser-access`, `ANTHROPIC_API_KEY` och `DEFAULT_MODEL`. Klienten skickar inte längre `model`.
- Saknas de två miljövariablerna: kasta ett tydligt fel ("Saknar EXPO_PUBLIC_SUPABASE_URL …") som dialogen redan visar vänligt.
- Skapa `.env.example` med bara variabelnamnen (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`), utan värden. Ta bort `EXPO_PUBLIC_ANTHROPIC_API_KEY` ur koden och från `.env.example`.
- Uppdatera kommentarhuvudet i `claudeProxy.ts` (det säger idag att anropet går direkt).

## Det Daniel måste göra (du leder honom, ett steg i taget, kort)

Daniel är inte van vid terminal och backend. Be inte om flera saker samtidigt. Be honom **aldrig klistra in nycklar i chatten**; han skriver dem själv i terminalen eller `.env`.

1. Skapa ett konto och projekt på supabase.com (region EU, helst Stockholm). Projektnamn "kroona".
2. Kopiera **Project URL** och **anon public key** (Settings → API) till `.env` som `EXPO_PUBLIC_SUPABASE_URL` och `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
3. Skapa en **ny** nyckel i Anthropic Console, döp den "kroona-proxy". (Den gamla nyckeln har legat i appens kod; den ska återkallas när allt fungerar.)
4. Kör dessa i terminalen, en i taget (skriv exakta kommandon åt honom, med `npx supabase` så inget behöver installeras globalt): `login`, `link --project-ref <ref>`, `secrets set ANTHROPIC_API_KEY=<den nya nyckeln>`, `functions deploy claude-proxy`.
5. Han återkallar den gamla nyckeln i Anthropic Console när testet nedan är godkänt, och tar bort den ur `.env`.

## Verifiering

- `curl` mot den deployade funktionen med anon-nyckeln: ett enkelt svar, ett anrop med `show_products` (ska ge `productIds`), ett anrop med fel verktygsnamn (ska ge 400), ett utan anon-nyckel (ska ge 401). Skriv resultatet i rapporten.
- I appen: en dialog i Hitta ger svar och produktkort som förut. Daniel testar på enheten.
- `grep` efter `ANTHROPIC` och `api.anthropic.com` i koden utanför `supabase/` ska ge noll träffar.

## Dokument

- `docs/plan.md`: bocka steg A i Fas 0.5, ta bort teknisk-skuld-raderna om API-nyckeln i klienten och `claude-sonnet-5`. Lägg till en rad i Teknisk skuld: "Proxyn saknar hastighetsbegränsning och per-användare-skydd (kräver inloggning, steg C). Görs före telefonbygge (steg F)."
- `CLAUDE.md`: om den nämner nyckeln i klienten, uppdatera.

## Gör inte

- Inga tabeller, ingen inloggning, ingen `supabase-js`, ingen annan Edge Function.
- Ingen hastighetsbegränsning nu (kräver databas/konton, steg B–C).
- Rör inte Dialogens UI eller promptar.
