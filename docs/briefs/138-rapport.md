# Rapport brief 138 — Spärr på klicken i `go`

## Du behöver köra, i den här ordningen
Inget är kört eller deployat. Kör ett kommando i taget från repots rot.

```
npx supabase db push --remote --yes
npx supabase secrets set GO_RATE_SECRET=$(openssl rand -hex 32)
npx supabase functions deploy go
npm run db:verify
npm run tracking:verify
```

1. **Migrationen** `20261221100000_go_rate.sql` skapar spärrtabellen, funktionen `go_register` och städjobbet i pg_cron.
2. **Secreten** slumpas direkt i kommandot och skrivs aldrig ut. Den behöver inte sparas någon annanstans. Byts den, börjar alla IP-nycklar om från noll.
3. **Deploy:** den nya `go` anropar `go_register`, så migrationen måste vara körd först. Annars svarar varje klick 500 och köpknappen visar ett fel.
4. **db:verify:** under "Spärren i go (brief 138)" ska fall 1–6 och städningen vara ✅. Före migrationen står där ⚠️ INTE KONTROLLERAT.
5. **tracking:verify:** visar att klickflödet från brief 103–105 fungerar som förut.

När allt är grönt är fyndet från brief 103 löst (se `plan.md`).

## Vad som gjordes
- **Migration** `supabase/migrations/20261221100000_go_rate.sql`:
  - **`private.go_rate`** har kolumnerna `visitor_key`, `offer_id`, `click_id`, `per_offer` och `created_at`. RLS är på utan policyer, och alla rättigheter är borttagna, även för service_role. En check-regel tillåter bara nycklar av formen `u:<uuid>` eller `ip:<64 hex>`, så ett IP i klartext kan inte sparas.
  - **`public.go_register(...)`** (security definer, bara service_role) gör kontrollen och registreringen i ett anrop. Det tar transaktionslås, först per erbjudande och sedan per nyckel, och svarar på ett av tre sätt:
    - `repeat`: samma nyckel och erbjudande inom fönstret, med giltigt klick. Svaret har det gamla `click_id` och den gamla adressen.
    - `limited`: över ett tak. Inget sparas.
    - `new`: klicket sparas i `clicks` och `go_rate`.
  - **pg_cron** `go-rate-cleanup` (minut 17 varje timme) tar bort rader äldre än 24 timmar via `private.go_rate_cleanup()`.
- **`supabase/functions/go/index.ts`:**
  - Nyckeln är `u:<user_id>` för POST med användare. Annars är den `ip:` + HMAC-SHA256 av `"<YYYY-MM-DD>|<ip>"` med `GO_RATE_SECRET`.
  - Taken står i `GO_LIMITS` överst i filen: 10 minuter, 30 klick per nyckel och 120 per erbjudande.
  - HEAD och förhandsvisningar känns igen på user agent (`BOT_UA`, briefens lista). De får 302 till erbjudandets vanliga adress, utan klick.
  - Över taket svarar GET 302 till den vanliga adressen, och POST svarar `{ url, click_id: null }`.
  - Erbjudandet slås nu upp före spärren (`findOffer`), så 404-reglerna är oförändrade.
- **Appen klarar `click_id: null`:** `lib/db/clicks.ts` läser bara `url` och öppnar den. Ingen ändring behövdes.
- **Tester** `scripts/verify-go-limits.ts`, körs från `db:verify`:
  - Fall 1–6 i briefens ordning, förutom att fall 2 körs sist eftersom det fyller nyckelns tak.
  - Skriptet tar bort sina klick och sina rader i `go_rate`.
- **`scripts/tracking-verify.ts`:** tar bort spärrens rad efter varje klick den gör. Annars skulle dubblettspärren slå ihop dess klick, till exempel att `newClick` i E2 anropar samma erbjudande flera gånger.
- **Docs:** `fas05-datamodell.md` 1c har ett nytt avsnitt "Spärr på klicken". I `plan.md` är fyndet från brief 103 markerat som byggt, och det räknas som löst när du har kört kommandona ovan.

## Klientens IP
`go` läser den första adressen i `x-forwarded-for`. Supabase Edge Functions sätter klientens adress där, och det är den header Supabases egna exempel för spärrar använder. Jag har inte kunnat se den i den deployade funktionen.

Fall 1 i db:verify visar om det fungerar. Om IP-nyckeln saknas står det "ingen nyckel" i raden, och fall 1 och 2 fallerar. Det kan bero på två saker: att secreten saknas, eller att headern är tom.

## Egna beslut
- **Taken ligger som konstanter i `go`** och skickas till `go_register`, i stället för en rad i databasen. Talen står på ett ställe, men en ändring kräver en ny deploy. Testskriptet har samma tal och måste ändras samtidigt.
- **Kolumnen heter `visitor_key`, inte `key_hash`.** Användarnyckeln är `u:<user_id>` utan hash. Briefen säger att nyckeln är `user_id`, och det är inget IP. Prefixet skiljer de två sorterna åt.
- **Taket per erbjudande gäller även POST utan nyckel**, alltså när secreten saknas och ingen användare finns. Annars skulle den vägen sakna spärr helt. Med secreten satt gäller det bara GET, som briefen säger.
- **HMAC-indata är `datum|ip`.** Nyckeln byts vid midnatt UTC, så ett klick strax före och strax efter midnatt räknas som två besökare. Det är högst ett extra klick per besökare och dygn.
- **HEAD och robotar** slår upp erbjudandet först. Ett okänt eller utgånget erbjudande ger 404 som förut, och ett giltigt ger 302 till `offers.url`, alltså den vanliga adressen. För Awin är det Awin-länken utan `clickref`.
- **Över taket och för robotar loggar `go` en varning** med erbjudandets id, men inget om besökaren.
- **Dubblettens adress** är `clicks.target_url` från det tidigare klicket, så svaret blir exakt detsamma.

## Avvikelser
- **Tester som inte går att köra här:** de nya testerna kräver att migrationen, secreten och deployen är gjorda. Jag har bara kört dem mot databasen utan migrationen, och då hoppar de över med ⚠️, som de ska. Ingen av fall 1–6 har alltså körts mot den riktiga `go`.
- **Deno saknas lokalt,** så `go` är bara kontrollerad med esbuild (syntax). `supabase/functions` ligger utanför appens tsc. Typfel i funktionen syns först vid deploy.
- **Taket per erbjudande (120) testas inte,** eftersom briefens testlista inte har med det. Ett test skulle kräva 121 klick från olika nycklar.
- **tracking:verify är ändrat,** vilket briefen inte nämner. Utan ändringen skulle den spärras av sina egna dubbletter.
