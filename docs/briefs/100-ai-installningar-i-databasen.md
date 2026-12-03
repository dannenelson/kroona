# Brief 100 — AI-inställningar i databasen och Haiku

**Mål:** Dialogens modell och gränser ligger i en inställningstabell i databasen, så att Daniel kan byta modell eller justera gränser för alla användare utan ny version av appen och utan ny deploy av proxyn. Dialogen byter till Claude Haiku 5.5 för att sänka kostnaden.

**Fas:** 0.5. Kort brief. Efter den här: **101** fältkällor, rangordning mellan källor och låsta fält.

---

## Bakgrund

- Modellen bestäms redan i proxyn, inte i appen (`supabase/functions/claude-proxy/index.ts`): `MODEL = "claude-sonnet-5-5"`, `MAX_TOKENS = 1024`, `MAX_SEARCHES = 3`, `MAX_HITS = 12`, `MAX_SHOWN = 6`, och taket per dygn via `AI_DAILY_LIMIT` (100). Ett byte i dag kräver en ändring i koden och en deploy av proxyn.
- Daniel vill testa Claude Haiku 5.5 (`claude-haiku-5-5`) för att sänka kostnaden, och kunna byta tillbaka eller justera utan deploy.

## Läs först

- `supabase/functions/claude-proxy/index.ts`, `docs/briefs/98-rapport.md`, `scripts/` för `dialog:verify`
- Skills: `supabase:supabase`, `anthropic-skills:product-self-knowledge` (aktuella modell-id:n)

## Gör

1. **Tabell `private.ai_settings`** (en rad, eller nyckel–värde, välj och motivera): modell, max tokens, sökningar per svar, träffar per sökning, kort per svar, tak per användare och dygn. Bara service role läser och skriver; Daniel ändrar i Supabase Studio.
2. **Proxyn läser inställningarna** från tabellen, med en kort cache (cirka 60 s) så att inte varje anrop går till databasen. Saknas raden eller är ett värde ogiltigt används dagens värden i koden som reserv.
3. **Säkerhetsräcken i proxyn:** modellen måste finnas i en lista med tillåtna modeller i koden (Haiku 5.5 och Sonnet 5.5; kontrollera de exakta id:na), och talen har tak (t.ex. max tokens högst 2 048, sökningar högst 5, kort högst 6). Ett ogiltigt värde i tabellen ger reserven och en varning i loggen, aldrig ett fel för användaren.
4. **Byt till Claude Haiku 5.5** genom att sätta modellen i tabellen (migration eller seed).
5. **`dialog:verify`** kör alla testfrågor med Haiku och visar svarstiderna. Kör dem också en gång med Sonnet (genom att ändra raden tillfälligt) och jämför tid och om svaren klarar kontrollerna. Sätt tillbaka Haiku efteråt.
6. Uppdatera kommentaren högst upp i proxyn.

## Gör INTE

- Låta appen välja modell eller skicka inställningar.
- Ändra systemprompten, verktygen eller tonen.
- Bygga ett gränssnitt för inställningarna (portalen, D4).

## Klart när

- [ ] `supabase db push` och `migration list` stämmer. Proxyn är deployad.
- [ ] `dialog:verify` går igenom med Haiku. Tider för Haiku och Sonnet i rapporten.
- [ ] En ändring av modellen i tabellen slår igenom inom cirka en minut utan deploy (visa hur du provade).
- [ ] Ett ogiltigt modell-id i tabellen ger reserven, inte ett fel.
- [ ] Anon och vanliga användare kan inte läsa eller ändra tabellen.
- [ ] Committat och pushat.

## Rapportera

Spara rapporten som `docs/briefs/100-rapport.md`:
1. Vad som gjordes, och **dina egna beslut** (tabellens form, cache, tak).
2. Tider och kvalitet: Haiku mot Sonnet för testfrågorna. Märks skillnaden i svaren? Visa ett par svar sida vid sida.
3. **Så ändrar Daniel inställningarna** i Studio, i tre rader.
