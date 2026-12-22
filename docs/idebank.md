# Idébank

Idéer som inte är prioriterade än. Flytta till `plan.md` när de ska byggas.

- **Eget omslag på egna samlingar** (Daniel, 2026-11-20, brief 32): som Spotify-spellistor ska man kunna ladda upp en egen omslagsbild. Idag är omslaget en mosaik av de fyra första produkterna (`CollectionMosaic`).
- **Mer i butiksraden** (brief 113 och 115, 2026-12-07): speditörer som rader (speditör, tid, pris) med `leaf` vid fossilfria eller klimatkompenserade alternativ, leveranstid i raden ("Fri frakt · 1–2 dagar"), retur ("Fri retur inom 30 dagar"), betalsätt som text, butiksbetyg och omdömen, pristrend ("Lägre än vanligt", bara när prishistorik bevisar den), hämta i butik med avstånd (platsbehörighet), Demo som skick. Kräver data från portalen (Fas 1) och prishistorik. Idag visas frakt, lager, skick, butikens hållbarhetsindex och butikens sida.
- **"Visa alla" som egen skärm** (brief 35): Följer-sektionerna expanderar idag på plats; med många följda kan en egen lista med sök/sortering behövas.
- **Sortering av egna samlingar** (brief 35): t.ex. senast ändrad eller A–Ö när listan växer.
- **Ordningen på produkter i egna samlingar** (2026-11-26): kan inte ändras idag, det finns ingen dragbar lista i appen. Bygg tillsammans med en gemensam drag-och-släpp-komponent.
- **Hem-pillarna filtrerar inget ännu** (brief 63): delad `productFilters` finns redan; koppla till hyllorna när Hem får riktig logik.
- **Statusfältets färg följer bilden** (2026-11-26): alternativ till den svaga tinten överst på sidor med bild överst (`overlay.statusBarTint`). Kräver att varje bild märks som ljus eller mörk.
- **Automatisk avstavning** av titlar (2026-11-26): idag handsatta mjuka bindestreck, och iOS väljer själv brytpunkt när ett ord har dem. Små kort utan logotyp använder ingen avstavning. Bibliotek med svenska regler är en Fas 1-fråga när innehållet blir levande.
- **Notisernas läst-läge sparas inte** (brief 64): sparas mellan sessioner först med riktiga notiser (Fas 1).
- **Ikon före texten på Följ-knappar** (company-add/company-check, user-add/user-check): avvisad för Fas 0, texten är tydlig nog.
- **Elektronik-pill i Följer** (2026-11-26): Följer har pillar för Alla, Kläder, Möbler, Begagnat och följda områden, men ingen för Elektronik.
- **Ångra i snackbarerna** (brief 61, 2026-11-26): fanns inte sedan tidigare; överväg på sikt.
- **Kai som namn på AI:n** (2026-11-25): arbetsnamn för röstdialogen, könsneutralt. Kontrollera varumärke, uttal på svenska och engelska och betydelse innan det visas. Aldrig "Fråga Kroona".
- **Kommentarer på produkter** (2026-11-27, Fas 1+): användare kommenterar produkter, andra ger tumme upp/ner (hjälpsam eller inte), profilen visar antal bidrag. Uppmuntrar användare att bygga profiler. Kräver konton och moderering.
- **Betygens datakälla** (2026-11-27, Fas 1+): bara bekräftade köp, eller alla? Öppet. Ett tomt betygsfält är inte önskvärt.
- **Certifikat och initiativ per produkt** (2026-11-27): hur de ska visas på företag och produkt är öppet. Hållbarhetsindexet får en sheet "Så räknar vi" (brief 70).
- ~~**Önskelistor med delning och reservation** (2026-11-27, Fas 1+): delas med andra användare, visas hos mottagaren under "Delas med dig", mottagare reserverar produkter, andra inbjudna ser reservationer, ägaren ser dem inte. Lik GoWish. Se spec-forslag.md B5.~~ Flyttad till plan.md 2026-12-15 (spec-forslag K), design 2026-12-18 (wireframes §11).
- **"Köpt" på delade önskelistor** (2026-12-18): ett läge efter Reserverad, som i GoWish. Kan kopplas till Kroonas klick och köp när köpet gått via Kroona.
- **Visa vem som reserverat** för andra mottagare (2026-12-18): underlättar samordning ("Pappa tar skorna"). I dag bara "Reserverad" (spec-forslag K7).
- **Listans namn och bild i förhandsvisningen** av en delad önskelista (Daniel 2026-12-21): när länken `kroona.com/o/<token>` delas i Messenger, iMessage eller Slack visar förhandsvisningen i dag en allmän text, eftersom sidan är statisk (brief 139 / sajtens brief 07). Med en server bakom `/o/` (t.ex. en Edge Function som skriver `og:title` och `og:image` per lista) kan den visa "Annas önskelista" och en produktbild. Tänk på integriteten: förhandsvisningen hämtas av tredje part.
- **Varningar, pausat och stängt konto** (Daniel 2026-12-22): moderering i steg. Första versionen (brief 145) kan bara dölja innehåll. Sedan: **pausat konto** (profil och samlingar dolda för andra, kan inte publicera, kan logga in och se varför, återaktiveras från portalen när innehållet tagits bort), **varningar** som räknas per konto, och **permanent stängt** efter upprepade brott. Kräver riktlinjer för användare som de godkänner, och en historik per konto i portalen.
- **Sök efter personer i Hitta** (2026-12-22): sök på namn och @användarnamn. Väntar tills vidare (Daniel); utan den nås riktiga profiler bara via delade önskelistor och följarlistor.
- **Hälsningsfraserna på Hem med och utan namn** (Daniel, 2026-12-02): se över alla fraser i `lib/greetings.ts` så att varje fras har en variant som fungerar utan namn (gäst, konto utan namn). I dag tas namnet bara bort, och "Nattugglan" ensamt blir konstigt.

## Webbplatsen (kroona.com)

- **Animerad gradient med brus på logotypen** (Daniel, 2026-12-04, pausad): effekten i https://codepen.io/LukyVj/pen/poOjqBv (en konisk gradient och två radiella ljusfläckar som rör sig långsamt, med kornigt brus ovanpå). Bara aktuell för webbplatsen, inte för appen. Görs enklast med samma CSS-bakgrund på ett element och logotypen som mask (`mask-image: url(logo.svg)`). Stilla med Minska rörelse.
