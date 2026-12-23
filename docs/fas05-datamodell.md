# Kroona — Datamodell (Fas 0.5, håller för Fas 1)

*Status 2026-11-30: **1a klar** (beslut i slutet av 1a). **1b klar** (beslut i slutet av 1b). **1c klar** (beslut i slutet av 1c). Datamodellen är klar för en kodbrief. Företagsportalen ligger i `foretagsportal-ia.md`.* *2026-12-01: **Databasen är byggd** (brief 86): schema, RLS och seed i Supabase. Tillägg mot modellen ovan står i "Tillägg vid bygget" sist i dokumentet.* *2026-12-01: **Steg B är byggt (86–87):** appen läser katalogen från Supabase (`lib/db/`).* *2026-12-02: **Del 2 (inloggning) beslutad.** **Steg C byggt (88–90):** anonymt konto, användardatan i Supabase, inloggning med Apple och e-post med kod, ihopslagning med befintligt konto, logga ut och radera konto.*

*Underlag: spec-forslag avsnitt D, plan.md (Fas 0.5, steg B–E), idebank v7 ("Produktdatabas och handlaranslutning"), research-findings-log v26 (affiliatenätverk), Spec v1.19 avsnitt 3/6/8/9 + spec-forslag A/B (= innehållet i v1.20), samt koden: `types/catalog.ts`, `types/product.ts`, `data/*.ts` (läst 2026-11-30).*

*Det här är modellen på papper. Tabeller, SQL och åtkomstregler (RLS) skrivs i en egen kodbrief när modellen är godkänd.*

---

## Fas-taggar

| Tagg | Betyder |
|---|---|
| **0.5** | Byggs nu i Supabase och används av appen, med påhittad data. |
| **Förbereds** | Fältet eller tabellen finns i databasen men används inte än. Ingen logik, inget gränssnitt. |
| **Fas 1** | Finns inte i 0.5. Modellen lämnar plats för det. |

---

## Del 1a — Entiteter och relationer

### Så ser det ut utifrån (läs detta först)

**För konsumenten** finns två sorters sidor, och båda kan följas:
- **Varumärke**: det som står på produkten (J.Lindeberg, Sonora). Följer man ett varumärke får man uppdateringar om dess produkter oavsett vilken butik som säljer dem.
- **Butik**: där man köper (Nordic Nest, Återbruket). Följer man en butik får man uppdateringar om det butiken säljer och om dess egna samlingar.
- Om varumärke och butik är samma företag (J.Lindeberg säljer själv) visas de som **en enda sida**.

**För företaget** finns ett konto, en **organisation**. Kontot kan:
- äga ett eller flera varumärken (det är då **producent**), och/eller
- sälja produkter via en produktfil (det är då **återförsäljare**).

Nordic Nest är ett konto som säljer 100 märken. Märkena blir **inga egna konton**. De finns i Kroona som varumärkessidor utan ägare. Om Sonora skaffar ett konto en dag tar de över sin sida.

**Internt** håller Kroona isär det här: varumärke (vad varan är) och säljare (var den köps). Det är vad som gör det möjligt att visa samma produkt hos flera butiker.

### Översikt

```
Användare ──< Medlemskap >── Organisation ──< Varumärke (ägs av högst en organisation)
                                  │
                                  ├──< Källa (produktfil: direkt / nätverk / manuell)
                                  │
Varumärke ──< Produkt ──< Variant (storlek/färg, EAN)
                 │
                 └──< Erbjudande >── Organisation (säljaren)
                          │  (pekar på variant när den är känd, annars bara produkt)
                          └── kommer från en Källa

Användare ──< Klick >── Erbjudande          Klick ──< Konvertering (köp hos säljaren)

Kategori (träd, Kroonas)  ·  Område (Kroonas urval)  ·  Certifikat (register)

Samling (ägs av användare, organisation eller Kroona) ──< Samlingsrad >── Produkt
Användare ──< Sparad produkt          Användare ──< Följning (varumärke, butik, samling, område, person)
```

### De sex viktigaste besluten i 1a

1. **Återförsäljare delas upp i Organisation och Varumärke.** Organisationen är företaget (kontot, den juridiska parten). Varumärket är namnet på produkterna och har en egen sida som går att följa, med eller utan ägare. Om en organisation äger ett varumärke har den rollen **producent**. Om den har erbjudanden har den rollen **återförsäljare**. Den kan ha båda rollerna. Rollerna är inget fält som någon ställer in, utan följer av vad organisationen faktiskt har.
2. **Pris och lager ligger per variant.** En variant är en storlek eller färg, och har eget EAN om ett sådant finns. Varje produkt har minst en variant. Möbler utan storlekar har en enda variant, "standard".
3. **Ett erbjudande pekar alltid på en produkt och dessutom på en variant när den är känd.** Nya erbjudanden från en produktfil har alltid variant. Begagnat har det oftast inte. Varje begagnad annons sparas som ett eget erbjudande, och appen grupperar dem per tjänst ("Tradera fr. 199 kr", spec avsnitt 3). Därför behövs inga påhittade varianter för begagnat.
4. **En produkt kräver inget nytt erbjudande.** En produkt som bara finns begagnad är en vanlig produkt som saknar nya erbjudanden. Så fungerar det redan i dag (`isUsed`). *Hur en sådan produkt skapas, och om den får egna bilder, avgörs i 1b (Sellpy-frågan).*
5. **"Sparade produkter" blir ingen samling.** Det fungerar som i appen i dag: sparade produkter är en egen lista, och samlingar och önskelistor är något annat.
6. **Kroona äger taxonomin.** Kategoriträd, stilar och områden ägs av Kroona. Det som läses in från flöden översätts till Kroonas kategorier och aldrig tvärtom.

---

### Organisation och Användare

**Organisation** — *0.5*
Ersätter `Retailer` i koden. Företagskontot. Organisationer som säljer visas som **butikssidor** på Partnerdetalj. En organisation som säljer sitt eget varumärke (J.Lindeberg) visas som en enda sida tillsammans med varumärket.

| Fält | Kommentar | Fas |
|---|---|---|
| id, namn, slug | slug för läsbara adresser | 0.5 |
| profiltyp | `varumärke` · `butik` · `andrahand`. Styr bara hur profilen presenteras ("Om butiken", "Om tjänsten"). Motsvarar `retailerType`. Rollerna härleds, se ovan. | 0.5 |
| beskrivning, värdegrund | | 0.5 |
| logga, initial | | 0.5 |
| närvaro | online ja/nej + butiker (ort, senare adress). Butiker blir egen tabell först när lager per butik behövs (idébanken: lokal tillgänglighet) | 0.5 (som i dag), butikstabell Fas 1 |
| hållbarhetsindex, certifikat, initiativ | Företagets egna uppgifter, redigeras fritt av företaget (D3). Saknas → "Ej redovisat" (B1). Certifikat kopplas till registret. | 0.5 |
| kontakt, organisationsnummer, faktureringsuppgifter | Krävs för avtal och fakturering | Förbereds |
| kommersiellt läge | `nätverk` · `direkt` · `inget`. En organisation har aldrig båda samtidigt (D5). | Förbereds (0.5 kör bara `direkt` mot testbutiken) |
| status | `aktiv` · `dold` | 0.5 |

**Användare** — *0.5 (inloggning, steg C)*
En och samma användartabell för alla, byggd på Supabase-inloggningen. Konsumenten är utgångsläget. Företagsroller kommer via Medlemskap.

| Fält | Kommentar | Fas |
|---|---|---|
| id (från Supabase Auth), namn, @handle, bio, avatar | Den egna profilen (brief 64) | 0.5 |
| publik profil ja/nej | Personerna som går att följa (brief 37) blir **påhittade användare** i 0.5, i stället för en egen dummytabell | 0.5 |
| omslagsbild (`cover_url`), sociala kanaler (`social`) | Profildetaljens topp (brief 143). `social` är jsonb `{tjänst: användarnamn}` med tjänsterna instagram, tiktok, pinterest, youtube. Bion: högst 160 tecken och 3 radbrytningar | 0.5 |
| Kroona-admin ja/nej | Superadmin (D1). I 0.5 bara för Daniel, och används via Supabase Studio | 0.5 (flaggan), gränssnitt Fas 1 |

**Medlemskap** — *Förbereds*
Användare × Organisation × roll (`admin` · `medlem`). En användare kan tillhöra flera organisationer, till exempel en byrå (D4). Tabellen och några påhittade rader finns i 0.5 så att åtkomstreglerna kan skrivas rätt från början. Inloggning till portalen och inbjudningar kommer i Fas 1.

**Varumärke** — *0.5*
Har en egen sida som går att följa, med eller utan ägare. Utan ägare visar sidan namn, logga (om Kroona har den), produkterna och vilka butiker som säljer dem. Med ägare får sidan också den information som ägaren lägger in (beskrivning, hållbarhet, samlingar). **Byggt (brief 112):** sidan nås med varumärkets slug (`/partner/<slug>`); med ägare med organisationens slug som förut. Följs i `follows` med `target_type` brand och varumärkets id, i appen med sluggen som nyckel, och Följer-flödet (`private.feed_source`) ger varumärkets produkter för den. Får varumärket en ägare pekar samma följning på ägarens profil.

| Fält | Kommentar | Fas |
|---|---|---|
| id, namn, slug | | 0.5 |
| ägare | Organisation eller tomt (oägt, skapat från ett flöde) | 0.5 |
| logga | | 0.5 |
| beskrivning | Från ägaren. Saknas för oägda varumärken | 0.5 |
| alias | Andra stavningar som förekommer i filer ("J. Lindeberg", "J.LINDEBERG"), så att de hamnar på samma varumärke. Tillagt 2026-11-30 efter genomgången av portalens admin-del | 0.5 |
| ägarskap verifierat (datum, av vem) | Steget "claima varumärke" (D5) | Förbereds |

Hur dagens data går över: J.Lindeberg, Filippa K, Weekday, H&M och Lindex blir en organisation och ett varumärke som ägs av den. Nordic Nest och Royal Design blir organisationer med profiltypen butik. Sonora, Ljusverket, Ekens Verkstad och Nordform blir **oägda varumärken** som säljs via butikerna, vilket redan är fallet i dag. Återbruket och Budrummet blir organisationer med profiltypen andrahand.

---

### Produkt, Variant och Erbjudande

**Produkt** — *0.5*
Den kanoniska posten: varan oberoende av var den säljs. Har varken pris eller skick.

| Fält | Kommentar | Fas |
|---|---|---|
| id, namn, varumärke | | 0.5 |
| kategori | Ett löv i Kroonas kategoriträd (ersätter `category` + `type`) | 0.5 |
| stil | Ur Kroonas stillista | 0.5 |
| kön, åldersgrupp | Bara kläder, som i dag | 0.5 |
| beskrivning | Finns inte i appen i dag, men alla flöden har den | 0.5 |
| material, tillverkningsland | Ersätter `facts` | 0.5 |
| hållbarhetsindex | Varifrån värdet får komma avgörs i 1b. Saknas → "Ej redovisat" | 0.5 |
| bilder | Egen tabell: url, ordning, proportion (ersätter `imageUrl`, `images` och `aspectRatio`) | 0.5 |
| betyg, antal omdömen | **Dummy.** Den riktiga källan är öppen (B2) | 0.5 (dummy) |
| först sedd | **"Nyhet" räknas ut från detta datum** i stället för den manuella flaggan `isNewArrival`. Förslag: nyhet i 30 dagar. | 0.5 |
| utvald | Ersätter `featured`. Bara Kroona sätter den | 0.5 |
| grupp-id från källan | Flödets id för att knyta ihop varianterna (item_group_id). Används vid matchning (1b) | 0.5 |
| status | `aktiv` · `dold` · `sammanslagen` (pekar då på den produkt den slogs ihop med) | 0.5 (status), sammanslagning Fas 1 |

**Modell** — *0.5 (beslut 2026-12-03)*
Produkter som är samma modell i olika färger (eller klädslar). Varje färg är en egen produkt med egna bilder, varianter (storlekar) och erbjudanden, och ett eget kort i listor och sökningar. Modellen kopplar ihop dem, så att Produktdetalj kan visa "Finns även i" (designtråden).

| Fält | Kommentar | Fas |
|---|---|---|
| id, varumärke, namn | Namnet utan färg ("Soffbord Lund") | 0.5 |
| produkter | Produkten pekar på högst en modell (`model_id`, valfri) | 0.5 |
| hur kopplingen kom till | `auto` (samma källa, regel 4b) · `admin` (beslut i kön) | 0.5 |

**Variant** — *0.5*

| Fält | Kommentar | Fas |
|---|---|---|
| id, produkt | | 0.5 |
| storlek, storlekssystem | T.ex. M, EU. Tomt för möbler (`standard`). Råvärdet ur flödet | 0.5 |
| tolkad storlek (`size_kind`, `width_cm`, `length_cm`, `size_sort`, `size_key`) | **Härledd ur storleken (brief 109)**, sätts av en trigger vid varje skrivning (alla importvägar) och när produkten byter kategori. `size_kind`: `apparel` (XXS–XXXL, även S/M, i alla kategorier, även bokstäver i Hem; tal 20–60 i Mode › Kläder som jeansmidja och EU-storlekar; W/L-par som "W32 L34", brief 110), `shoe` (tal 16–50 i Mode › Skor), `dimension` (B×L i cm), `diameter` (ett tal i Hem & inredning, eller med Ø), `one_size`, annars null (No size, tomt, okänt). `width_cm`/`length_cm` för mått, `width_cm` för diameter. `size_sort`: bokstäver i skalans ordning (100–180), tal i Kläder stigande (200 + tal), W/L på midja och sedan längd (300 + midja + längd/100), skor stigande (1000 + storlek), One size sist (9000); mått efter yta och sedan bredd. `size_key`: normaliserad nyckel för filtren ("M", "42", "One size", "160x230", "ø200"). Tolkningen tål x, X, ×, *, mellanslag, decimalkomma och "cm". Inga fältkällor eller lås (härlett) | 0.5 |
| färg | Färgen på produkten (en färg per produkt sedan beslutet 2026-12-03 om modeller; flödets färg sparas på varianten) | 0.5 |
| EAN/GTIN | Valfritt. Det säkraste sättet att matcha samma vara hos flera säljare (1b) | 0.5 |
| egen bild | Valfri, t.ex. när färgen skiljer | 0.5 |

**Erbjudande** — *0.5*
Kopplingen mellan en produkt och en säljare: var och hur varan kan köpas.

| Fält | Kommentar | Fas |
|---|---|---|
| id, produkt, variant (valfri), säljare (organisation) | Variant finns alltid för nya erbjudanden från en fil | 0.5 |
| källa | Vilken produktfil erbjudandet kom från (1b) | 0.5 |
| säljarens eget id | Radens id i säljarens fil, så att nästa inläsning uppdaterar rätt rad | 0.5 |
| ny eller begagnad | `ny` · `begagnad` | 0.5 |
| skick (bara begagnat) | **A–F enligt Svensk Handels skala**, som Prisjakt använder (research v24): A som ny · B mycket gott · C gott · D acceptabelt · E dåligt · F endast reservdelar. Används för att filtrera och jämföra. Ersätter fritexten `conditionNote` | 0.5 |
| tjänstens egen skicktext | Det som tjänsten själv skriver (t.ex. Vinted "Mycket bra"). Visas i appen när det finns och översätts till A–F. Översättningen per tjänst ställs in när den första riktiga tjänsten ansluts | 0.5 (fältet), översättningstabeller Fas 1 |
| prisläge | `fast` · `auktion` (bara begagnat) | 0.5 |
| pris, valuta | Lagras i ören | 0.5 |
| frakt | Text, som i dag | 0.5 |
| länk | Säljarens produktsida. Appen länkar aldrig dit direkt, utan via Kroonas redirect (1c) | 0.5 |
| senast sedd i källan | Om erbjudandet försvinner ur filen markeras det som utgånget, det raderas inte | 0.5 |
| status | `aktiv` · `utgången` · `fel` (felet syns för handlaren i portalen, Fas 1) | 0.5 |
| lager | `i lager` · `få kvar` · `slut`, eller tomt när källan inte anger något (brief 114). Bara från källan: antal (`stock_quantity`, `number_available`; få kvar vid högst 3), status (`stock_status`) eller ja/nej (`in_stock`). Härleds aldrig. | 0.5 |

**Källa** — *0.5 (bara typen direkt)*
En produktfil eller annan väg in för en organisation. Hur inläsning, ägarskap per fält och konflikter fungerar beskrivs i 1b.

| Fält | Kommentar | Fas |
|---|---|---|
| id, organisation | | 0.5 |
| typ | `direkt` · `nätverk` · `manuell` | `direkt` och `manuell` (seed) 0.5. `nätverk` förbereds |
| format, adress | Google Shopping-kompatibel fil (XML/CSV), samma som till prisjämförelsesajterna | 0.5 |
| nätverk, program-id | T.ex. Adtraction och programmets id | Förbereds |
| aktiv, senast inläst, resultat | Översikt per inläsning (antal rader, fel) | 0.5 |

---

### Klick och Konvertering

Fälten finns med här för att visa relationerna. Flödet (redirect, hur köpet rapporteras tillbaka och provisionens statusar) beskrivs i 1c.

**Klick** — *0.5*
click_id, användare (valfri: även utloggade klick loggas), erbjudande, säljare, källa, tidpunkt, var i appen klicket kom ifrån (produktdetalj, dialog …), länken som klicket skickades vidare till.

**Konvertering** — *0.5 mot testbutiken*
click_id, säljare, säljarens order-id, ordervärde, valuta, provision, status (`pending` · `confirmed` · `cancelled` · `paid`) med historik, och var rapporten kom ifrån (`direkt-API` eller `nätverk`). `nätverk` förbereds.

---

### Taxonomi och urval (Kroona äger)

**Kategori** — *0.5*
Ett träd där varje kategori har en förälder. Trädet är beslutat 2026-12-02, se **Kategoriträdet** nedan: Mode och Hem & inredning överst, sedan nivå 2 och 3. **Begagnat blir ingen kategori** i databasen, eftersom en produkt kan finnas både ny och begagnad. Begagnat är en egenskap hos erbjudandet, med skick A–F. Appen visar fortfarande Begagnat som ett kategorikort, men listan räknas fram ur erbjudandena, precis som i dag.

**Stil** — *0.5*
En lista som Kroona förvaltar (Minimalistisk, Skandinavisk, Urban, Vintage, Sportig, Lyxig).

**Område** — *0.5*
Namn, beskrivning, bild och ett urval (kategorier och stilar), som `AreaFilter` i dag.

**Certifikat** — *0.5*
Ett register med namn, utfärdare och förklaring (`data/certifications.ts`). Certifikaten kopplas till organisationer, och senare även till produkter.

---

### Listmotorn och synlighet (brief 95)

- **Listor i databasen:** `list_products(params)` ger en sida kortrader (24) och totalen, `product_facets(params)` ger antal per filtervärde, snabbval och vilka filter som visas, och `search_suggestions(terms)` ger de sökförslag som har träffar. De läser två förberäknade vyer i schemat `private` (`product_list` och `list_offers`), som `refresh_product_list()` uppdaterar efter seed, när en inläsning är klar och efter bildfasen.
- **Synlighet:** funktionerna körs som ägaren (security definer), men vyerna innehåller bara synliga rader: aktiv produkt, aktivt varumärke och minst ett aktivt erbjudande från en aktiv organisation. RLS gäller samma sak för tabellerna. Erbjudanden syns bara från aktiva organisationer, och en produkt syns bara när den har minst ett sådant erbjudande.
- **Säljs inte längre (brief 111):** en aktiv produkt vars erbjudanden alla är utgångna syns fortfarande via RLS (utgångna erbjudanden från en aktiv organisation är läsbara), men finns inte i listmotorns vyer (`list_offers` har bara aktiva erbjudanden). Regeln: den visas **bara i egna listor** (Sparade produkter, egna samlingar, önskelistor), på sin plats i ordningen, och på Produktdetalj när den öppnas därifrån. Appen markerar den (`Product.unavailable`, inget aktivt erbjudande) och tar bort den ur alla katalogurval (`fetchProducts` utan slugs, och `useProductsBySlugs` om inte `includeUnavailable`): Hem, Följer, kategorier, sök, dialogen, Liknande och andras samlingar. Utgångna erbjudanden visas aldrig. Ingen databasändring behövdes. **Undantag:** säljs produkten bara av en dold eller inaktiv organisation syns den inte alls (inget synligt erbjudande), inte heller i egna listor.
- **Dolda organisationer:** `organizations.status = 'hidden'` döljer säljaren, dess erbjudanden och produkter som bara den säljer (Testbutiken och "Testbutikens Egna"). Inläsningen fungerar som vanligt.
- **Gamla slugs** leder vidare via `product_slug_redirects` (dummyprodukterna fick läsbara slugs).

### Samlingar, sparat och följningar

**Samling** — *0.5*

| Fält | Kommentar | Fas |
|---|---|---|
| id, namn, beskrivning, omslag | | 0.5 |
| typ | `samling` · `önskelista` (brief 75). Kan inte ändras efteråt | 0.5 |
| ägare | Exakt ett av: användare, organisation, Kroona | 0.5 |
| synlighet | `privat` · `publik`. Önskelistor är alltid privata | 0.5 |
| urval | `handplockad` (rader, se nedan) eller `regel` (varumärke eller stil, som `filter` i dag) | 0.5 |

**Samlingsrad**: samling, produkt, position, tillagd. Med position går det att ändra ordningen senare, vilket finns i idébanken.

**Sparad produkt**: användare, produkt, tidpunkt. *0.5*

**Följning**: användare, vad som följs (`varumärke` · `butik` · `samling` · `område` · `person`), id och tidpunkt. *0.5.* Alla varumärken går att följa, även de som saknar ägare. När varumärke och butik är samma företag räknas en följning av sidan som att man följer båda. **Person (brief 144b):** en följning av en person är samma sak som en godkänd följare. En publik profil följs direkt; en privat profil ger en **följförfrågan** (`follow_requests`) som ägaren godkänner (blir en följning) eller nekar (tas bort, utan spår). De som följer en privat profil ser den och dess samlingar märkta Publik. Följarsiffran är riktig för riktiga konton, påhittad för de påhittade personerna.

**Förvalt följda** (`defaultFollowed`): räknas inte längre som data. Det blir något som ges till nya konton, till exempel att Kroonas samlingar följs från start. *0.5.*

**Fas 1+:** kommentarer med tumme upp/ner (B2). Riktiga följarsiffror. I 0.5 är siffrorna påhittade eller räknas fram från påhittade följningar. *Delade önskelistor, "Delat med mig" och reservationer (B5) flyttades 2026-12-15 till före lansering (spec-forslag K), se nedan.*

### Delade önskelistor (spec-forslag K, design 2026-12-18)

*0.5, före lansering. Design i `wireframes.md` §11.* *2026-12-18: **Databasdelen är byggd** (brief 136, migrationen `20261218100000_shared_wishlists`): tabellerna, åtkomstreglerna, funktionerna, triggrarna och `notifications`. Namn och detaljer står i "Tillägg vid bygget". Appen, webbsidan och länken kommer i 137–139.*

| Var | Fält | Kommentar |
|---|---|---|
| Samlingsrad (bara önskelistor) | `variant_id` (valfri), `quantity` (1–10, standard 1), `note` (valfri, högst 140 tecken) | Ägarens önskemål. Varianten måste höra till radens produkt. Färg är en egen produkt och behöver inget fält |
| Delningslänk (`wishlist_links`) | önskelista, `token`, skapad, återkallad | Token slumpas (minst 128 bitar) och går inte att gissa. Högst en aktiv länk per lista: en ny länk återkallar den gamla |
| Mottagare (`wishlist_members`) | önskelista, användare, tillagd, via länk | Skapas när ett riktigt konto (inte gäst, inte ägaren) öppnar en aktiv länk. Ägaren kan ta bort, mottagaren kan lämna |
| Reservation (`wishlist_reservations`) | samlingsrad, användare, antal, tid | Summan av antal per rad får inte överstiga radens `quantity`. Kontrolleras i databasen, så att två som reserverar samtidigt inte båda lyckas |

**Åtkomstregler:**
- **Ägaren läser aldrig reservationer**, varken i tabellen, som antal eller via en vy eller funktion. Inget som ägaren kan anropa får ge ett svar som beror på reservationer.
- **Mottagare** läser listan, raderna och reservationerna på listan. Användar-id syns bara på de egna. Andras visas som "Reserverad", utan vem (K7).
- **Webben:** funktionen `shared_wishlist(token)` (security definer, öppen för anon) ger ägarens visningsnamn, listans namn och raderna med önskemål och kortdata. Aldrig reservationer eller mottagare. En återkallad token ger samma svar som en okänd. Gästen i appen använder samma funktion. **Sedan 2026-12-21** (sajtens brief 08, migrationen `20261221120000_shared_wishlist_store_count`) har varje rad också `store_count` (antal olika säljare med ett aktivt erbjudande, nya och begagnade) och `has_used` (minst ett av dem begagnat). Båda räknar bara säljare som syns i appen (`organizations.status = 'active'`, som policyn på `offers`), och köplänken (`offer_id`) väljs med samma regel, så att webben aldrig länkar till en dold säljare. Säljs produkten inte längre: 0 och false. Uppgifterna gäller produkten, inte listan.
- Att bli mottagare och att reservera kräver riktigt konto (`is_anonymous` falskt i JWT:n), som övriga regler från brief 91.

**När något ändras:**
- Ägaren **tar bort en rad** eller **tar bort listan**: berörda reservationer tas bort, och de som reserverat får en notis.
- Ägaren **sänker antalet** under det som är reserverat: reservationerna tas bort i omvänd ordning (senaste först) tills summan ryms, med notis.
- Ägaren **byter storlek**: reservationen ligger kvar, och den som reserverat får en notis.
- En mottagare **tas bort eller lämnar**: hennes reservationer tas bort, utan notis.
- **Radera konto:** medlemskap och reservationer tas bort (cascade). Ägarens listor tas bort, med notis till dem som reserverat.
- Ägaren märker aldrig något av detta.

**Övrigt:**
- **Klick** från webbsidan sparas med "var i appen" = webb, delad önskelista. Redirecten är `go` via GET (steg E).
- **Notiser** kräver en riktig notistabell (i dag dummy). Före lansering räcker notiser i appens notislista. Push är öppet.
- Länken som väntar genom installation eller inloggning (K9) sparas bara på enheten, aldrig i databasen.

---

### Så går dagens kod över

| I dag (`types/catalog.ts`) | Blir | Notering |
|---|---|---|
| `Retailer` | Organisation (+ Varumärke för `brand`) | `retailerType` → profiltyp. `brandName` → ägt varumärke. `followers` → räknas fram |
| `CatalogProduct.brand` (text) | Produkt → Varumärke (id) | |
| `category` + `type` | Kategori (löv i trädet) | |
| `style`, `gender`, `ageGroup` | Oförändrade, som fält på Produkt | |
| `imageUrl`, `images`, `aspectRatio` | Tabell med produktbilder | |
| `facts` | material, tillverkningsland, certifikat | |
| `isNewArrival` | Räknas fram från "först sedd" | |
| `sustainabilityScore` | Produkt: hållbarhetsindex (källan i 1b) | |
| `Offer` | Erbjudande, nu med variant (valfri), källa och säljarens eget id | `retailerId` → säljare (organisation) |
| `conditionNote` | Skick A–F + tjänstens egen skicktext | Testdatan får A–F |
| `Area` / `AreaFilter` | Område | |
| `Collection` + `curator` | Samling med ägare | `curator.kind: 'retailer'` → organisation |
| `UserCollection` | Samling (ägare = användare) + Samlingsrad | `productIds` → rader med position |
| "Sparade produkter" | Sparad produkt | |
| `FollowTarget` | Följning | `retailer` → `varumärke` eller `butik` |
| `Person` | Användare med publik profil | Påhittade konton i 0.5 |
| `Product` (kortformatet), `toCardProduct` | Oförändrat i appen. Fälten räknas fram ur databasen i stället för ur `data/` | Bytet görs i en egen brief (steg B) |

### Utanför 1a (medvetet)

- Arkivet med dialoger och sökningar ligger kvar lokalt på enheten. Synk mellan enheter är Fas 1 (A3).
- Notiser och idéer (`data/notifications.ts`, `data/ideas.ts`) är fortfarande demodata i appen.
- Riktiga betyg (B2).

### Beslut (Daniel, 2026-11-30)

1. **Man följer varumärken och butiker.** Alla varumärken har en sida som går att följa, även de som saknar ägare. Varumärken som en butik säljer blir inga egna konton. Om varumärke och butik är samma företag visas de som en sida.
2. **"Nyhet" räknas fram automatiskt**: en produkt är ny i 30 dagar från första inläsningen. **Ändrat 2026-12-03 (brief 95):** produkter som kommer med i en källas *första* inläsning blir aldrig Nyhet (`products.initial_load`, sätts av `import_apply` när källan saknar en tidigare lyckad körning). Först produkter som dyker upp i senare körningar räknas som nya. Seedens dummyprodukter behåller sin märkning.
3. **Personer blir påhittade användarkonton** i 0.5.
4. **Begagnat är ingen kategori i databasen** utan en egenskap hos erbjudandet. Varje begagnat erbjudande har skick A–F (Svensk Handel) och, när det finns, tjänstens egen skicktext.

### Kvar att verifiera
- Att Svensk Handels A–F är samma standard som Hållbar E-handels skickgradering (research v24, 🔍).
- Hur Tradera, Blocket, Vinted och Sellpy anger skick, och hur det översätts till A–F. Görs när den första riktiga tjänsten ansluts.

---

## Del 1b — Data in: källor, vem som får ändra vad, matchning

### Kort version

- **Pris, lager och länk** kommer alltid från säljarens egen fil. Ingen annan källa får röra dem, inte heller Kroona.
- **Produktens beskrivning** (namn, bilder, material, kategori) kan komma från flera källor. Den som äger varumärket väger tyngst. En återförsäljare får bara fylla i det som saknas, aldrig skriva över.
- **Kroona-admin** får rätta kategori, matchning och uppenbara fel. En rättelse låses, så att nästa inläsning inte tar bort den.
- **Samma produkt från två butiker** känns igen i första hand på EAN-numret. Utan EAN (vanligt i mode) blir det ett förslag i en kö som Kroona-admin går igenom.
- **Varje värde vet var det kom ifrån.** Det gör att reglerna ovan går att följa och att man kan se varför något ser ut som det gör.

### Vem får ändra vad

| Vad | Vem bestämmer | Hur det ändras | Fas |
|---|---|---|---|
| **Erbjudande**: pris, lager, länk, frakt, skick | Säljaren | Bara via säljarens egen fil. Fel rättas i filen (D3). | 0.5 |
| **Produkt**: namn, beskrivning, bilder, material, tillverkningsland, varianter | Varumärkets ägare, i första hand | Via ägarens fil. Senare även direkt i portalen (Fas 1). | 0.5 (fil) |
| Samma fält, när varumärket saknar ägare | Den första källan som levererar produkten, sedan fyller andra källor i luckor | Via filerna | 0.5 |
| **Produkt**: kategori, stil, kön, utvald, sammanslagning | Kroona | Mappas automatiskt från filen, Kroona-admin rättar och låser | 0.5 (via Supabase Studio), gränssnitt Fas 1 |
| **Produktens hållbarhetsindex** | Varumärkets ägare, eller DPP när det finns. **Aldrig en återförsäljare.** | Ägarens fil eller portal. Saknas → "Ej redovisat" | 0.5 (dummy, märkt självrapporterat), DPP Fas 1+ |
| **Företagsprofil**: beskrivning, logga, hållbarhet, certifikat, butiker | Företaget självt | Redigeras fritt i portalen (D3) | 0.5 (seed), portal Fas 1 |
| **Varumärkessida**: beskrivning, logga | Ägaren. Saknas ägare: Kroona | Portalen | 0.5 (seed), portal Fas 1 |

### Rangordning mellan källor (produktfält)

När två källor säger olika saker om samma produkt vinner den som står högst:

1. **Kroonas låsta rättelse** (överstyrning)
2. **Varumärkesägarens egen fil**
3. **DPP-data** (Fas 1+, bara för fält som DPP täcker: material, ursprung, hållbarhet)
4. **Återförsäljares filer**: fyller bara tomma fält. Finns flera återförsäljare vinner den som levererade först.
5. **Manuell inmatning / seed**

En lägre källa skriver aldrig över en högre. Om en högre källa slutar leverera ett värde (till exempel om varumärkets fil tappar en bild) faller fältet tillbaka till nästa källa i listan i stället för att bli tomt.

### Spårbarhet och överstyrning

**Fältkälla** — *0.5 (byggt i brief 101)*
För varje produktfält sparas **varje källas senaste värde**, inte bara vilken källa som vann: en rad per produkt, fält och källa i `product_field_sources` (värde, sort `lock`/`owner`/`retailer`/`seed`, rang 1–5, när källan först levererade och senast ändrade, och vem och varför för ett lås). Produktens synliga värde ligger kvar på produkten men räknas fram ur raderna: lägst rang vinner, vid lika rang den som levererade först. Att varje källas värde sparas är det som gör fallback möjlig: slutar en högre källa leverera ett fält (tomt värde i raden, eller produkten försvinner ur filen) tas dess rad bort och nästa källas sparade värde tar över, i stället för att fältet blir tomt.

Fält med fältkälla: namn, beskrivning, material, tillverkningsland, kategori, stil, kön, hållbarhetsindex och bilderna (som en lista per källa; den vinnande källans lista visas, ingen blandning). Utvald, status, sammanslagning, modell och slug sätts bara av Kroona. Hållbarhetsindex sparas bara från varumärkets ägare. Varumärkets ägare känns igen på att källans organisation äger produktens varumärke (`brands.owner_organization_id`).

*Hållbarhetsindex i filen:* kolumnen `kroona_sustainability` är bara en överenskommelse för testdatan (Testmärket, brief 101). Ett riktigt format bestäms när en ägare levererar index, eller via DPP.

**Överstyrning** — *0.5 (via Supabase Studio, byggt i brief 101)*
Kroona-admin ändrar ett fält och låser det (`field_lock`, rang 1). Låset sparas med vem, när och varför. Nästa inläsning sparar källans värde men hoppar över låsta fält, och loggar i `field_lock_deviations` (vyn `field_lock_report`) om källan nu säger något annat, så att admin kan se om låset fortfarande behövs. Låset kan tas bort (`field_unlock`), och då gäller rangordningen igen. Gränssnittet för det är Fas 1.

### Inläsning av en fil (steg D)

Samma väg för testbutiken i 0.5 och för riktiga butiker i Fas 1.

1. **Hämta filen** från adressen i Källa. Format: Google Shopping-kompatibel XML eller CSV, samma som butiker redan skickar till Prisjakt och PriceRunner. Inget eget Kroona-format (idebank v7).
2. **Läs varje rad och kontrollera den.** Obligatoriskt: säljarens id, titel, varumärke, pris, lager, länk, minst en bild. Mode dessutom: storlek eller grupp-id. Rader som saknar något loggas som fel och hoppas över.
3. **Hitta rätt erbjudande.** Finns säljarens id redan från samma källa → uppdatera pris, lager och övrigt.
4. **Annars, hitta rätt produkt** (se Matchning nedan) och skapa ett nytt erbjudande på den.
5. **Översätt kategori.** Filens kategori (`google_product_category` eller `product_type`) översätts till Kroonas kategori via en tabell per källa. Okända kategorier hamnar i kön.
6. **Det som saknas i filen** markeras som utgånget. Inget raderas.
7. **Spara resultatet**: antal nya, uppdaterade, utgångna och fel, med felorsak per rad. Det är detta handlaren ser i portalen i Fas 1.

**Hur ofta:** i 0.5 körs inläsningen med en knapp eller ett skript och dessutom ett par gånger om dagen. I Fas 1 räcker inte "minst dagligen" (spec §9), utan siktet är 4 gånger per dygn och bara när filen faktiskt ändrats, som hos Prisjakt och PriceRunner (research v24).

### Prisets aktualitet — Fas 1 (förslag 2026-12-18, ej beslutat)

*Bakgrund: Daniel hittade Dubbelkolla som billigast i Google Shopping, men priset på sajten stämde inte (research-findings-log, Dubbelkolla 2026-12-17). Några timmars fördröjning är branschstandard. Att visa ett pris som inte gäller är ett förtroendeproblem för Kroona, kan vara vilseledande marknadsföring, och skulle stoppa produkterna i Google Shopping (idébanken, Webben som ingång).*

Förslag, inget byggs i 0.5:
1. **Visa när priset senast kontrollerades** på Produktdetalj och i erbjudandelistan ("Pris kontrollerat i dag 14:10"). Kräver ett fält per erbjudande: **pris senast bekräftat** (tid för senaste inläsning där raden fanns med och priset lästes). Skiljer sig från "senast sedd i källan", som bara säger att raden fanns.
2. **Märk gamla priser.** Ett erbjudande vars pris inte bekräftats på till exempel 24 timmar får en brasklapp och räknas inte som "lägst pris" i sortering och jämförelse. Exakt gräns sätts med riktig data.
3. **Stickprovskontroll mot butikens sida.** Ett jobb hämtar butikens produktsida för ett urval erbjudanden och jämför priset med strukturerad data på sidan (schema.org), som Google gör. Avvikelser loggas och syns för butiken i portalen som fel per rad. Upprepade avvikelser kan dölja erbjudandet.
4. **Pris som gäller alla.** Priset i filen ska vara det som vem som helst kan köpa för. Medlemspriser och pris efter inloggning räknas inte som erbjudandets pris (kan visas som en egen rad senare). Krav i villkoren för butiker.
5. **Kontroll vid klick är inte möjlig i realtid** utan att hämta butikens sida medan användaren väntar. Förkastat tills vidare.

**Fält att lägga till i Fas 1:** Erbjudande → `price_confirmed_at`. Avvikelselogg (erbjudande, vårt pris, butikens pris, tid).

### Matchning: är det här samma produkt?

Reglerna prövas i den här ordningen. Den första som träffar gäller.

| # | Regel | Resultat | Fas |
|---|---|---|---|
| 1 | Samma källa och samma säljar-id | Samma erbjudande, uppdateras | 0.5 |
| 2 | Samma EAN/GTIN på en variant | Samma produkt, automatiskt | 0.5 |
| 3 | Samma varumärke och samma artikelnummer (MPN) | Samma produkt, automatiskt | 0.5 |
| 4 | Grupp-id från samma källa | Varianterna samlas under samma produkt | 0.5 |
| 4b | Samma källa, samma varumärke och samma namn (efter rensning), men annan färg | Ny produkt, **kopplad till samma modell** som den befintliga. Ingen kö (beslut 2026-12-03) | 0.5 |
| 5 | Inget av ovan, och raden kommer från **varumärkets ägare** eller ett **varumärke bara den här säljaren har** (t.ex. Nordic Nests egna märken) | Ny produkt. Ingen kö behövs. | 0.5 |
| 6 | Inget av ovan, och samma varumärke finns redan från en annan källa | Ny produkt **plus ett förslag i matchningskön**: antingen "samma produkt" (slå ihop) eller "samma modell, annan färg" (koppla till modellen) | 0.5 (förslagen skapas), kö-gränssnitt Fas 1 |

**Matchningskön** — *Förbereds (tabell och förslag i 0.5, gränssnitt Fas 1)*
Ett förslag består av den nya produkten, en eller flera kandidater och en enkel likhetspoäng (varumärke, namn, färg, kategori, pris; senare bildlikhet). Kroona-admin väljer:
- **Samma produkt**: produkterna slås ihop. Erbjudandena flyttas till den som blir kvar, den andra får status `sammanslagen` och pekar vidare, så att samlingar och sparade produkter fortsätter fungera.
- **Olika produkter**: förslaget stängs och kommer inte tillbaka.
- **Dela**: en tidigare felaktig sammanslagning görs om till två produkter igen.

Beslutet sparas som en regel, så att samma par inte föreslås igen vid nästa inläsning.

**Medan förslaget väntar** visas produkten som en egen produkt. Det kan ge en tillfällig dubblett, men hellre det än att butikens produkter är osynliga tills någon hunnit titta (se beslut nedan).

### Begagnat: Sellpy och produkter som bara finns begagnade

**Hur begagnat lagras.** Varje annons från en begagnattjänst sparas som ett eget begagnat erbjudande (pris, skick, länk). Appen visar dem som i dag, grupperade per tjänst: "Sellpy fr. 199 kr". Det följer spec §3, och samtidigt finns informationen per annons kvar om vi vill visa mer senare.

**Produkter som bara finns begagnade uppstår på två sätt:**
1. En produkt har funnits ny men butikerna har slutat sälja den. Produkten ligger kvar i katalogen med sina begagnade erbjudanden. Det här blir den vanligaste vägen, och precis det fall där begagnat är mest värt.
2. Kroona-admin lägger in produkten för hand, till exempel en klassiker.

**Sellpy-frågan (avviker från spec §3).** Sellpy har miljontals unika enstycksvaror utan EAN. Två vägar:

| | A. Bara matchade (rekommenderas) | B. Allt normaliseras |
|---|---|---|
| Vad | Sellpy-annonser som matchar en befintlig produkt (varumärke + namn/artikelnummer) blir begagnade erbjudanden på den. Övriga visas inte. | Varje Sellpy-vara blir en produkt med egen bild och data, även utan motsvarighet i katalogen. |
| För | Följer spec. Katalogen förblir ren. Ingen bildhantering. | Mycket mer begagnat syns. |
| Emot | Mycket av Sellpys utbud syns inte. | Miljontals enstycksprodukter i katalogen, svår kvalitet, dubbletter, egen bildhantering. Kräver spec-ändring. |

**Min rekommendation:** A nu, och ta upp B igen när Sellpys flöde faktiskt är läst (research v26: oklart om programmet ens har ett flöde). Modellen klarar båda, så valet låser inget.

### Testdata för 0.5 (steg D)

Den påhittade testbutikens fil bör innehålla minst:
- en produkt med EAN som redan finns hos en annan butik (regel 2, kopplas automatiskt till samma produkt),
- en produkt utan EAN som liknar en befintlig (regel 6, hamnar i kön),
- ett eget märke som bara testbutiken har (regel 5),
- ett plagg i flera storlekar med grupp-id (regel 4),
- en rad med fel (saknar pris),
- och en andra version av filen där ett pris ändrats och en produkt försvunnit (uppdatering och utgånget erbjudande).

### Beslut (Daniel, 2026-11-30)

1. **Sellpy:** A. Bara annonser som matchar en befintlig produkt visas. B prövas igen när Sellpys flöde är läst.
2. **Omatchade produkter visas direkt** som egna produkter medan förslaget väntar i kön. Tillfälliga dubbletter accepteras.

### Beslut (Daniel, 2026-12-03): färger
3. **Varje färg är en egen produkt, och färgerna hör ihop som en modell** (alternativ D). I listor och sökningar har varje färg ett eget kort, så "soffbord vitt" ger det vita och "soffbord svart" det svarta. Produktdetalj visar de andra färgerna ("Finns även i", utformas i designtråden). Pris och lager följer varje färg och säljare. Storlek är fortsatt en variant inom produkten. Inom samma källa kopplas färgerna automatiskt (regel 4b); mellan källor föreslås kopplingen i kön. Ersätter tanken i 1a att färg alltid är en variant. *Senare tillval:* listor kan visa en färg per modell, utan att datan ändras.

---

## Del 1c — Data ut: klick, köp och provision (steg E)

### Kort version

- **Varje klick ut till en butik går via Kroona.** Kroona sparar klicket, ger det ett id (click_id) och skickar användaren vidare till butiken med id:t i länken.
- **När någon köper** rapporterar butiken köpet tillbaka med samma id. Då vet Kroona att köpet kom via Kroona och kan räkna provision.
- **Provisionen** går igenom statusarna Pending → Confirmed → Paid, eller Cancelled vid retur (spec §5).
- **I 0.5** görs allt mot en påhittad testbutik. Hela kedjan ska gå att visa i telefonen: klick i appen, köp i testbutiken, köpet syns hos Kroona.
- **Nätverk** (Awin, Adtraction m.fl.) använder samma klick, men köpet rapporteras av nätverket i stället för av butiken. ~~Det är Fas 1.~~ **Ändrat 2026-12-04:** byggs i 0.5 mot Awin (HomeRoom), se beslut nedan.

### Flödet steg för steg

| # | Vad händer | Direktavtal (0.5) | Via nätverk (Fas 1) |
|---|---|---|---|
| 1 | Användaren trycker "Köp hos …" i appen | Appen anropar Kroonas redirect med erbjudandets id | Samma |
| 2 | Kroona sparar ett **Klick** med nytt click_id | Samma | Samma |
| 3 | Användaren skickas vidare | Till butikens länk med click_id tillagt (`?cid=…`, spec §6) | Till nätverkets spårningslänk, med click_id i nätverkets sub-id-fält (research v26) |
| 4 | Användaren köper hos butiken | Butikens kassa läser cid | Nätverket registrerar köpet |
| 5 | Köpet rapporteras till Kroona | Butiken anropar Kroonas **konverterings-API** (spec §6) | Kroona hämtar köp från nätverkets API och matchar på sub-id |
| 6 | Kroona sparar en **Konvertering** med status Pending | Samma | Samma |

Kroonas egen klicklogg gäller alltid, oavsett källa. Det enda som skiljer är varifrån köpet rapporteras (förslaget till spec §6 i D).

### Regler när ett köp rapporteras

Ett köp godkänns om:
- click_id finns och hör till samma organisation som rapporterar,
- klicket är högst **30 dagar** gammalt (spec §5),
- säljarens order-id inte redan är registrerat (skydd mot dubbletter),
- anropet har organisationens egen nyckel.

Annars sparas rapporten som avvisad med orsak, så att den går att felsöka.

Attribution enligt spec §5: senaste klick vinner, hela ordervärdet vid köptillfället räknas, delretur minskar provisionen proportionellt.

### Provisionens statusar

| Status | När | Vem ändrar | Fas |
|---|---|---|---|
| **Pending** | Köpet är rapporterat | Automatiskt | 0.5 |
| **Cancelled** | Hel retur. Vid delretur ändras beloppet och statusen står kvar | Butiken via API:t (direkt) eller nätverket | 0.5 (direkt) |
| **Confirmed** | Returperioden har gått ut utan retur | Automatiskt, efter organisationens returperiod | 0.5 |
| **Paid** | Kroona har fakturerat och fått betalt | Kroona-admin (i 0.5 för hand i Supabase Studio) | 0.5 (för hand), fakturering Fas 1 |

Varje statusändring sparas i en historik med tid och orsak.

### Det som behövs i modellen utöver 1a

| Var | Fält | Fas |
|---|---|---|
| Organisation | provisionssats (%), returperiod (dagar), nyckel för konverterings-API:t | 0.5 (testbutiken), avtalshantering Fas 1 |
| Klick | giltigt till (30 dagar fram) | 0.5 |
| Konvertering | provisionssats vid köpet (så att en senare ändring i avtalet inte påverkar gamla köp), returperiodens slut, belopp efter retur | 0.5 |
| Avvisad rapport | inkommande data, orsak, tidpunkt | 0.5 |
| Nätverkstransaktion | nätverk, transaktions-id, sub-id, status från nätverket | Förbereds |

### Testbutiken i 0.5

Testbutiken behöver kunna ta emot klicket och "sälja". Testbutiken blir **en enkel webbsida** på Loopia (se beslut nedan) med:
- en produktsida per produkt i testbutikens fil (samma länkar som i filen),
- en köpknapp som skickar köpet till Kroonas konverterings-API med cid, order-id och belopp,
- en knapp för att göra retur på en order (hel eller del).

Då går hela kedjan att visa i telefonen.

### Inte i 0.5

- **Kroonas attributionslager** (spec §7): att läsa av andra nätverks parametrar och redovisa vem som "vann". Fas 1+.
- **Statistik och provisionsöversikt för butiken** (spec §8). Det hör till portalen, Fas 1. I 0.5 syns allt i Supabase Studio. **Ändrat 2026-12-04:** Kroona-admin får sidan Klick och köp i portalen redan i 0.5 (E4). Butikens egen vy är fortfarande Fas 1.
- **Fakturering.**
- **Tillägg för Shopify och WooCommerce** (spec §6). Fas 1, när en riktig butik ska anslutas.

### Testfall för steg E

- Klick → köp → Pending → returperioden går ut → Confirmed → markeras Paid.
- Klick → köp → hel retur → Cancelled.
- Klick → köp → delretur → lägre belopp.
- Samma order rapporteras två gånger → den andra avvisas.
- Köp med ett click_id som är äldre än 30 dagar → avvisas.
- Klick utan inloggning → köp → registreras ändå.

### Beslut (Daniel, 2026-11-30)

1. **Testbutiken blir en enkel webbsida på Loopia**, på en underdomän till kroona.com (t.ex. `testbutik.kroona.com`). Statisk HTML och JavaScript räcker: sidan läser `cid` ur adressen och anropar Kroonas konverterings-API i Supabase. API:t måste tillåta anrop från den domänen (CORS).
2. **Man kan klicka vidare utan att vara inloggad**, och köpet räknas ändå. Kontot behövs bara för att knyta ihop köp mellan enheter. Preciserar spec §4 (tas med i Del 3).

### Beslut (Daniel, 2026-12-04)

1. **Båda spåren byggs i 0.5**, i ordningen klicket (E1), direkt (E2), nätverk (E3) och portalsidan Klick och köp (E4). Nätverksspåret flyttar en del av Fas 1 hit, som en följd av att HomeRoom via Awin lästes in i steg D.
2. **Redirecten** är Edge Function `go`: POST från appen med användarens JWT (svarar med adressen, appen öppnar den) och GET `/go/<erbjudande_id>` med 302 för webben och test. `kroona.com/go/…` och `api.kroona.com` kommer i Fas 1.
3. **Klicket** sparar click_id (`kr_` + 12 tecken), erbjudande, produkt, variant, säljare, källa, kanal (direkt eller nätverk), användare eller null, var i appen, mål-adress, tid och giltigt till (+30 dagar). Inget IP och ingen user agent.
4. **Klick-id ut:** `cid` för direktbutiker, Awins `clickref` (före destinationsadressen) för Awin.
5. **Ordervärdet räknas exkl. moms och frakt** även för direktbutiker, som i Awins villkor. Konverterings-API:t tar emot frakten som ett eget fält (spec-forslag I).
6. **Nätverksspåret:** Awin avgör attributionen. Kroona avvisar inte ett köp från nätverket, men markerar det om klicket är äldre än 30 dagar. Statusarna följer Awins: pending → Pending, approved → Confirmed, declined eller deleted → Cancelled, utbetald → Paid. Provisionen är Awins belopp, Kroona räknar den inte själv.
7. **Testbutikens produkter** nås av Kroona-admin i appen. Vanliga användare ser dem inte.
8. **Inga riktiga köp** hos HomeRoom i 0.5. Det provas senare.
9. **Köp via nätverk utan Kroona-klick** (ingen clickref, eller en okänd) sparas ändå som köp, märkta "utan Kroona-klick". Pengarna kommer från nätverket oavsett. Kroonas klickstatistik räknar dem inte (brief 105).

### Spärr på klicken (brief 138, 2026-12-21)

Ingen ska kunna fylla klickloggen med falska eller dubbla klick, men en riktig användare kommer alltid fram till butiken.

- **Nyckel per besökare:** `user_id` för POST med användare (anonym eller inloggad). POST utan användare och alla GET får en HMAC-SHA256 av klientens IP (första adressen i `x-forwarded-for`) och dagens datum (UTC), med secreten `GO_RATE_SECRET`. Saknas secreten finns ingen IP-nyckel: `go` loggar en varning och bara taket per erbjudande gäller.
- **Dubbletter:** samma nyckel till samma erbjudande inom 10 minuter, med det tidigare klicket fortfarande giltigt, ger samma `click_id` och adress och ingen ny rad (GET och POST).
- **Tak:** högst 30 nya klick per nyckel och 10 minuter, och högst 120 nya klick per erbjudande och 10 minuter via GET (och POST utan nyckel). Över taket sparas inget, men GET svarar ändå 302 till erbjudandets vanliga adress och POST `{ url, click_id: null }`. Talen står i `GO_LIMITS` i `supabase/functions/go/index.ts`.
- **Förhandsvisningar och robotar** (user agent enligt en kort lista, t.ex. `facebookexternalhit`, `Slackbot`, `bot`) och `HEAD`: 302 till den vanliga adressen, inget klick.
- **Lagring:** `private.go_rate` (nyckel, erbjudande, click_id, tid), RLS utan policyer. Kontroll och registrering sker i ett anrop, `public.go_register` (security definer, bara service_role), med transaktionslås per nyckel och erbjudande. Nyckeln och raderna finns aldrig i `clicks`. pg_cron (`go-rate-cleanup`, minut 17 varje timme) tar bort rader äldre än 24 timmar. Inget IP i klartext, ingen user agent och inga cookies sparas någonstans.

---

## Kategoriträdet (D0, beslutat av Daniel 2026-12-02)

Princip i `spec-forslag.md` F1–F2. Nivå 1 är kort på Hitta, nivå 2 text-flikar i Kategorivyn, nivå 3 pillar. Google-id är `google_product_category` ur Googles produkttaxonomi (version 2021-09-21, den senaste).

**Så mappas en rad:** filens `google_product_category` jämförs med id:na nedan. Ett id gäller även alla dess underkategorier hos Google. Finns flera träffar vinner det mest specifika id:t (Throw Pillows 4454 ligger under Decor hos Google men går till Textil › Kuddar & plädar). Delar flera Kroona-kategorier samma id, eller har Google ingen underkategori (Skor), avgör butikens `product_type` via mappningstabellen per källa. Det som inte går att avgöra hamnar i kön (kategorimappningen).

**Mappningstabellen per källa (`category_mappings`, brief 102):** databasen är master. Reglerna (butikens kategoriprefix → Kroona-kategori, eller "hoppa över") ändras i portalen (portal.kroona.com › Kategorimappning), med vem och när på varje regel. Längsta prefix vinner, och en ändring gäller från nästa inläsning. Filerna i `supabase/mappings/` är bara startvärden för en ny miljö: `db:seed` skriver dem bara för en källa som saknar regler helt, så att en regel som ändrats eller tagits bort i portalen aldrig kommer tillbaka. Bara bladkategorier kan väljas i portalen.

| Nivå 1 | Nivå 2 | Nivå 3 | Google-id |
|---|---|---|---|
| **Mode** | | | 166, 5181 |
| | **Kläder** | | 1604 |
| | | Toppar & t-shirts | 212 (delas, `product_type` avgör) |
| | | Skjortor & blusar | 212 (delas) |
| | | Tröjor & stickat | 212 (delas) |
| | | Hoodies & sweatshirts | 212 (delas) |
| | | Ytterkläder | 203 |
| | | Byxor & jeans | 204 |
| | | Shorts | 207 |
| | | Klänningar & kjolar | 2271, 1581, 5344 |
| | | Kostym & kavaj | 1594 |
| | | Underkläder & sov | 213, 208 |
| | | Badkläder | 211 |
| | | Träningskläder | 5322 |
| | **Skor** | | 187 |
| | | Sneakers, Kängor & boots, Finskor, Sandaler, Tofflor | Inga Google-id (Google delar inte upp skor), `product_type` avgör |
| | **Väskor** | | 6551, 5181 |
| | | Handväskor | 3032 |
| | | Ryggsäckar | 100 |
| | | Plånböcker | 2668 |
| | | Resväskor | 107 |
| | **Accessoarer** | | 167, 188 |
| | | Smycken | 188 |
| | | Klockor | 201 |
| | | Solglasögon | 178 |
| | | Mössor & kepsar | 173, 2020 |
| | | Halsdukar & sjalar | 177 |
| | | Handskar | 170 |
| | | Bälten | 169 |
| **Hem & inredning** | | | 436, 594, 696, 4171, 638 |
| | **Möbler** | | 436 |
| | | Soffor | 460 |
| | | Fåtöljer | 6499 |
| | | Stolar | 443 |
| | | Bord | 6392 |
| | | Förvaring | 6356, 464 |
| | | Sängar | 6433 |
| | **Belysning** | | 594 |
| | **Textil** | | 4171 |
| | | Mattor | 598 |
| | | Gardiner | 2882 |
| | | Kuddar & plädar | 4454, 1985 |
| | | Sängkläder | 569 |
| | **Dekor** | | 696 |
| | | Vaser | 602 |
| | | Ljus & ljusstakar | 588, 2784, 4770 |
| | | Tavlor & speglar | 9, 595, 597 |
| | | Krukor | 721 |
| | **Kök & servering** | | 638 |

**Elektronik** (Elektronik › Teknik) ligger kvar som testkategori i demot utanför trädet (spec-forslag F2).

**Inte avgjort här:** var Google-id:na lagras (kolumn eller tabell), hur dagens 20 produkter flyttas till de nya löven och vilka kort Hitta visar. Det tas i brief 94 och i designtråden.

---

## Tillägg vid bygget (brief 86, 2026-12-01)

Det här tillkom när modellen blev tabeller. Grundregeln var att allt appen visar i dag ska ha en plats i databasen.

| Var | Tillägg | Varför |
|---|---|---|
| Erbjudande | `original_price_minor` (ordinarie pris, valfritt) | Nedsatt-filtret (brief 77) |
| Erbjudande | Ett nytt erbjudande per variant och säljare | Pris och lager ligger per variant, som en produktfil levererar det |
| Variant | En per storlek och färg. Storlekssystem `letter` eller `EU` | Storleks- och färgfiltret (brief 77) |
| Produkt | Certifikat via `product_certifications` | FSC på en produkt (modellen sa "senare även till produkter") |
| Produkt, Organisation | Hållbarhetsindex och betyg med en decimal (1,0–5,0) | Datan har decimaler |
| Organisation | Initiativ som jsonb `[{title, description}]` | Titel och beskrivning visas var för sig |
| Varumärke | `status` (`active` · `hidden`) | Åtkomstregeln filtrerar på den |
| Samling | `logo_url`, `tag` (båda valfria) | Kroonas samlingslogotyper och etiketten visas i appen |
| Användare | `slug` och `initial` | Rutten till Profildetalj och initialen visas i appen |
| Alla offentliga tabeller | uuid som id, plus `slug` = dagens id i `data/` | Lokal användardata och rutterna pekar rätt |
| Kategori | `image_url` på rotkategorierna (brief 87) | Kategorikorten på Hitta |
| Samling, Organisation | `position` (brief 87) | Redaktionell ordning som appen visar (hyllor, Upptäck varumärken) |
| Samling | `default_followed` (brief 88) | Förvalt följda för nya konton. Triggern `private.handle_new_user` på `auth.users` skapar profil och följningar |
| Profil | `name` har standardvärdet `''` (brief 88) | Anonyma konton har inget namn förrän de loggar in (89) |
| Profil | Visningsnamnet `name` ändras av användaren (brief 134): 1–40 tecken efter trim, flera mellanslag blir ett, inget krav på unikhet. Triggern `profiles_check_name` gäller ändringar via API:t. `name_set_by_user` sätts då, och varken namn eller handle fylls om av `handle_user_upgrade` | En check på kolumnen går inte: gäster har tomt namn, och ett långt Apple-namn får inte stoppa en inloggning |
| AI-proxyn | `private.ai_usage` (användare, dygn, antal) och `public.consume_ai_call`, som bara service role får anropa (brief 88) | Tak per användare och dygn i `claude-proxy` |
| Samling, Profil | Restriktiva RLS-regler: publik samling och publik profil kräver att `is_anonymous` är falskt i JWT:n (brief 89) | Bara riktiga konton gör något publikt |
| Profil | `handle` med formatet `^[a-z0-9]{2,30}$` (3–30 sedan brief 144a, se nedan). Triggern `private.handle_user_upgrade` på `auth.users` fyller namn och handle när kontot blir riktigt (Apples namn, annars delen före @, aldrig från en relay-adress) så länge profilen inte är publik (brief 89) | Handle genereras och bekräftas en gång när något görs publikt (beslut 5) |
| Ihopslagning | `public.merge_guest` (bara service role) och Edge Function `merge-guest`, som verifierar båda användarnas JWT (brief 89) | Gäst som loggar in på ett befintligt konto (beslut 4) |
| Radera konto | Edge Function `delete-account` (användaren ur JWT:n, `auth.admin.deleteUser`). Triggrar på `profiles` och `collections` tar bort andras följningar av en raderad person eller samling, eftersom `follows.target_id` saknar foreign key (brief 90) | Inga rader kvar efter radering (beslut 7) |
| Profilens topp (brief 143) | Migrationen `20261221140000_profile_top`: `profiles.cover_url` (text) och `profiles.social` (jsonb, standard `{}`). Triggern `profiles_check_extras` (`private.check_profile_extras`) gäller ändringar via API:t: bara riktiga konton (annars `42501`); bion trimmas, radslut blir `\n`, tom blir null, högst 160 tecken och 3 radbrytningar; `social` ska vara ett objekt med kända tjänster, värdet trimmas, inledande @ bort, gemener, tomt tar bort kanalen, och namnet ska följa tjänstens regler (`private.social_username_valid`, samma regler i `lib/social.ts`). Omslagsbilden ligger i bucketen `avatars` som `<user_id>/cover-<tidsstämpel>.jpg`, 4:3, högst 1 600 px bred. Läsning följer profilens RLS (hela raden), så en privat profil visar inget nytt | En check på kolumnen går inte: de påhittade personerna har redan bios, och seed skriver med service role. Policyerna för `avatars` gäller mappen, inte filnamnet, och behövde inte ändras. `delete-account` tar redan bort hela mappen |
| Användarnamn (brief 144a) | Migrationen `20261222090000_handle_rules`: formatet `^[a-z0-9]{3,30}$` (checken `profiles_handle_format`, den enda platsen i databasen där 3-gränsen sitter). `private.handle_reserved` säger om ett namn är reserverat: en fast lista (`me`, `admin`, `support`, `hjalp`, `help`, `info`, `kontakt`, `official`, `team`, `system`, `moderator` m.fl.), allt som innehåller `kroona`, och **företagens namn**: en organisations `slug` eller namn, eller ett varumärkes `slug`, namn eller alias (alla varumärken, även utan ägare), normaliserat som ett handle (`private.handle_normalize`: gemener, å/ä → a, ö → o, bara a–z och 0–9; "J.Lindeberg" → `jlindeberg`). Tabellerna läses direkt, så ett nytt varumärke är reserverat utan vidare. `handle_available` svarar `taken` för reserverade och `length` utanför 3–30. Triggern `profiles_check_handle` nekar (`23514`, meddelandet `handle_reserved`) när användaren själv byter till ett reserverat namn. `generate_handle` fyller ut till minst 3 tecken med `1` och undviker reserverade namn (reservnamnet är `anvandare`). Profiler nås i appen på `/profile/<handle>`; de påhittade personernas slug leder också rätt | Befintliga handles som krockar ändras inte (inga 2026-12-22). Triggern gäller bara appens roller, så Kroona-admin kan ge ett företag dess namn i Fas 1 (kortare än 3 tecken kräver att checken ändras) |
| Följförfrågningar (brief 144b) | Migrationen `20261222120000_follow_requests`: tabellen `follow_requests` (`requester_id`, `target_id`, `created_at`, nyckel båda id:na, cascade vid radering), läses av båda parter, skrivs bara av funktionerna. `follows`: en klient skapar bara en följning av en **publik** profil och aldrig av sig själv (restriktiv regel). Läsning: `profiles` och samlingar märkta Publik syns för ägaren, alla om profilen är publik, och de som följer (`private.can_see_profile`). Funktioner (security definer, användaren ur JWT:n, riktigt konto krävs, svar `ok` · `requested` · `already` · `denied` · `invalid`): `follow_person` (publik → följning, privat → förfrågan), `unfollow_person`, `withdraw_follow_request`, `follow_requests_list`, `follow_requests_count`, `approve_follow_request`, `decline_follow_request`, `followers_list`, `remove_follower`, och `profile_view(nyckel)` (handle, slug eller id) för Profildetalj: toppen, `is_public`, följarsiffran, antalet samlingar märkta Publik och tittarens läge (`following`, `requested`, `can_see`). Notiser: `follow_new` (trigger på `follows`, inte för påhittade personer eller gäster), `follow_request` (trigger på `follow_requests`, tas bort när förfrågan försvinner), `follow_accepted` (vid godkännande); payload med den andras `user_id`, `name`, `handle`, `avatar_url`. Privat → publik (trigger på `profiles`): förfrågningarna blir följningar utan notiser (`kroona.follow_quiet`). Publik → privat: följningarna ligger kvar | Toppen av en privat profil får alla se, men bara via `profile_view`, så att raden i `profiles` aldrig syns för andra än ägaren och följarna. Godkänn ger ingen "följer dig" till ägaren (hen godkände själv) |
| Riktlinjer (brief 145) | Migrationen `20261222150000_moderation`: `profiles.guidelines_accepted_at` och `guidelines_version` (text, i dag `'2026-12'`, `private.guidelines_version()`; appen har samma värde i `lib/guidelines.ts`). Sätts bara av `accept_guidelines(version)` (`ok` · `denied` för gäster · `invalid` vid fel version), som appen anropar när kontot blir riktigt. Triggern `profiles_moderation` ger `guidelines_required` (42501) om ett konto utan godkännande av den aktuella versionen gör profilen publik eller ändrar namn, användarnamn, bio, kanaler, profilbild eller omslagsbild; `collections_moderation` likadant när en samling görs publik. Spara privat fungerar | Gäller bara ändringar via API:t. En ny version av riktlinjerna kräver ett nytt godkännande av alla (arket vid start) |
| Ordfilter (brief 145) | `private.banned_words (word, in_handles)`: en kort lista med svenska och engelska grova ord, slurs och sexuella ord med böjningar. `private.has_banned_word(text)` jämför hela ord efter normalisering (gemener, 0→o 1→i 3→e 4→a 5→s 7→t @→a $→s; å/ä/ö kvar). Triggrarna `profiles_check_words` (namn, bio), `collections_check_words` (namn, beskrivning) och `collection_items_check_words` (anteckning) ger `banned_words` (23514). Användarnamn: ett ord ur listan som hela namnet, eller ett entydigt ord (`in_handles`) som del av namnet, räknas som reserverat (`handle_reserved`, `handle_available` → `taken`) | Hela ord, så att "Slutet" och "Fagerlund" går igenom. Daniel går igenom listan |
| Blockeringar (brief 145) | `blocks (blocker_id, blocked_id, created_at)`, cascade vid radering, bara den som blockerar läser sina rader, ingen skriver direkt. `block_user(id)` tar i en transaktion bort följningar och förfrågningar åt båda hållen, följnotiserna mellan dem och mottagarskap och reservationer i varandras önskelistor (utan notis); `unblock_user(id)`, `blocked_list()`. Åt båda hållen (`private.blocked_between`): policyn på `profiles`, `can_see_profile`, `profile_view` (svarar null, som för en profil som inte finns), `followable`, den restriktiva regeln på `follows`, `follow_requests_list`, `followers_list` och `wishlist_join` (`invalid`) | Den blockerade får aldrig veta: inga notiser och ingen rad hen kan läsa |
| Rapporter (brief 145) | `reports (id, reporter_id → auth.users on delete set null, target_type profile · collection, target_id, reason inappropriate · spam · impersonation · other, details 1–500, created_at, status open · dismissed · actioned, handled_by, handled_at)`. Partiellt unikt index: en öppen per rapportör och mål. RLS på utan regler och inga rättigheter för `anon`/`authenticated`: ingen läser rapporter via API:t, inte heller rapportören. Skrivs av `report_content(typ, id, orsak, text)` → `ok` · `already` · `denied` · `invalid` (riktigt konto, inte sig själv, bara användares samlingar, Annat kräver text) | Läses bara av Kroona-admin via portalens funktioner |
| Dölj (brief 145) | `profiles.name_hidden_at`, `bio_hidden_at`, `avatar_hidden_at`, `cover_hidden_at`; `collections.hidden_by_kroona_at`, `hidden_by`. Det dolda flyttas till `private.hidden_content (user_id, part, value, hidden_at, hidden_by)` och kolumnen töms (namnet blir "Användare"), så att ingen annan kan läsa det. Ägaren läser sitt med `own_hidden_content()`. Ändrar ägaren delen tas flaggan och det sparade bort (triggern `profiles_moderation`); flaggan på en samling kan bara admin ta bort. En dold samling syns inte i policyerna för publika samlingar och delade önskelistor, och räknas inte i `profile_view`. Notistypen `moderation_hidden` (payload `part`, för samlingar `list_name` och `collection_id`). Portalen: `admin_reports(status)`, `admin_report(typ, id)`, `admin_dismiss_reports`, `admin_hide_profile_part`, `admin_hide_collection`, `admin_show_collection` (Kroona-admin) | Bildfilen ligger kvar i lagringen; bara adressen tas bort ur profilen |
| Pausa konto (brief 149) | Migrationen `20261223100000_account_pauses`. `private.account_pauses (id, user_id → profiles on delete cascade, paused_at, paused_by → auth.users on delete set null, note 1–500, lifted_at, lifted_by)`, en aktiv paus per person (partiellt unikt index), historiken ligger kvar. `private.is_paused(id)`, `private.paused_for_viewer(id)` (pausad och inte den som läser). **Andra ser inte** den pausades profil (policyn på `profiles`, `can_see_profile`, `profile_view` svarar null), samlingar (`collection_summaries`, `list_products` via `private.lp_select`, `follow_feed`) eller delade önskelista via länken (`shared_wishlist` null, `wishlist_join` `invalid`). Den pausade räknas inte i följarlistor och följarsiffror, och syns inte bland förfrågningarna (`follow_requests_list`, `follow_requests_count`); följningarna och förfrågningarna ligger kvar. Ingen kan börja följa den pausade (`followable`, den restriktiva regeln på `follows`). **Den pausade själv** ser allt sitt som förut, och mottagare av en önskelista behåller listan, produkterna och sina reservationer. **Kan inte:** göra profilen publik eller ändra namn, användarnamn, bio, kanaler, profilbild eller omslagsbild (`profiles_moderation`), göra en samling publik (`collections_moderation`), följa (`follows_check_paused`, `follow_person` `paused`), godkänna förfrågningar (`approve_follow_request` `paused`), dela eller byta länk (`wishlist_share_link`, `wishlist_rotate_link`), gå med i en önskelista (`wishlist_join` `paused`) eller reservera (`wishlist_reserve` `paused`). Felet är `account_paused` (42501) med detaljen "Ditt konto är pausat.". En förfrågan från en pausad person till någon annan hoppas över när den andra gör sin profil publik (`accept_requests_when_public`), och `approve_follow_request` svarar `invalid`; förfrågan ligger kvar. **Kan:** spara, privata listor, ändra privata saker, avreservera och läsa. Appen läser `account_pause_state()` → `{paused, since}` (ingen anteckning). Notistyperna `account_paused` och `account_resumed` (payload `{}`). Portalen: `admin_pause_account(user, note, report_type, report_target)` → `ok` · `already` (inte sig själv, inte en admin; rapporterna blir åtgärdade), `admin_resume_account(user)` → `ok` · `not_paused`, `admin_paused_accounts()`; `admin_report` ger pausen (`pause`, `owner_pause`), `is_admin` och `owner_id` | Bildfiler som någon redan har adressen till går att öppna under pausen; olämpliga bilder döljs för sig (brief 145b). Gäller bara ändringar via API:t |
| Dolda bilder (brief 145b) | Migrationen `20261222170000_moderation_images` och Edge Function `moderate-image`. Bucketen `moderation` (privat, JPEG, högst 5 MB). Dölj av en profil- eller omslagsbild: `admin_hide_profile_part` sparar filens sökväg (`private.hidden_content.storage_path`) och ger den tillbaka; funktionen flyttar filen från `avatars` till `moderation` under samma sökväg (`<user_id>/<fil>.jpg`), så att den publika adressen ger 404. Visa igen: `admin_hidden_path` ger sökvägen, funktionen flyttar tillbaka filen och `admin_show_profile_part` sätter adressen igen (fungerar även för namn och bio). Läsning i `moderation`: ägaren (egen mapp) och Kroona-admin, via signerad adress (appen en timme, portalen tio minuter). Ingen laddar upp. Ägaren får ta bort sina filer där när de inte längre är dolda (`private.moderation_file_hidden`), vilket appen gör när bilden byts eller tas bort. `own_hidden_content` och `admin_report` ger sökvägarna. `delete-account` tömmer också användarens mapp i `moderation` | Flytten kräver service role (en fil kan inte flyttas mellan buckets i SQL). Databasen ändras först, så att en avbruten flytt aldrig lämnar en synlig adress till en dold bild |
| Profilbild (brief 133) | Publik bucket `avatars` (bara JPEG, högst 1 MB), filen `<user_id>/<tidsstämpel>.jpg` och adressen i `profiles.avatar_url`. Alla läser via adressen. Policyer på `storage.objects`: ett riktigt konto kan skriva och ta bort i sin egen mapp, en anonym användare kan inte skriva alls, och listning går bara i den egna mappen (annars kan vem som helst räkna upp användarnas id:n). Den gamla filen tas bort när en ny sparas, och `delete-account` tar bort filerna när kontot raderas |
| Samling, Följning | Restriktiva regler: en gäst (`is_anonymous`) kan inte skapa rader i `collections` och inte följa `person`. Befintliga listor kan ändras och tas bort (brief 91) | Egna listor och att följa personer kräver konto (beslut 3, ändrat) |
| Samling | Regeln för läsning: en samling märkt Publik som ägs av en användare syns för andra bara när ägarens profil är publik (`private.profile_is_public`). Inställningen på samlingen ligger kvar (brief 91) | Privat profil, 0.5-varianten av spec-forslag H3 |
| Profil | `handle_set_by_user` (sätts när användaren själv ändrar handle; då fylls det aldrig om automatiskt) och `public.handle_available(text)` → `ok` · `taken` · `invalid` · `length`, bara för inloggade (brief 91) | Handle i Inställningar med kontroll medan man skriver |
| Källa | `sources` med `format` (`awin_csv`; `google_xml`/`google_csv` finns som värden utan parser), `url_secret` = namnet på hemligheten (aldrig adressen), `storage_path` för testfiler och `selection` (urval, t.ex. 25 per kategori och 2 bilder) (brief 94) | Inläsningen av en fil (1b) |
| Källa, Produkt | Grupp-id per källa i `product_sources (source_id, source_group_id, product_id)` i stället för `products.source_group_id` (borttagen) (brief 94) | En produkt kan få erbjudanden från flera källor (regel 2), och varje källa har sitt eget grupp-id |
| Inläsning | `import_runs` (räknare, fas och markör), `import_errors`, `import_staging` (mellanlagring under en körning) och `import_image_queue`; funktionerna `import_select`, `import_apply` och `import_finish` (bara service role); privat bucket `feeds` (brief 94) | Edge Function `import-feed` delar inläsningen i steg inom gränserna för CPU och minne |
| Kategori | `category_mappings (källa, prefix → kategori, null = hoppa över)` och `category_google_ids` (brief 94) | Mappning per källa och Google-id för Google-format senare |
| Erbjudande, Bild, Variant | `offers.source_id` och `merchant_url` (unik per källa och säljar-id), `product_images.source_url` (unik), `variants.mpn` (regel 3) (brief 94) | Matchning, och att samma bild inte laddas ned två gånger |
| Samlingsrad (brief 136) | `variant_id` (FK `(variant_id, product_id)` → `variants (id, product_id)`, `on delete set null (variant_id)`), `quantity smallint` 1–10, `note` 1–140 tecken. Triggern `collection_items_check_wishlist` trimmar anteckningen (tom blir null) och ger 23514 om önskemål sätts i en vanlig samling | Ägarens önskemål. En borttagen variant gör raden till "valfri storlek" |
| Delning (brief 136) | `wishlist_links` (token 22 tecken base64url ur 16 slumpbytes, partiellt unikt index: en aktiv per lista), `wishlist_members` (primärnyckel lista + användare, `link_id`) och `wishlist_reservations` (FK till samlingsraden med `on delete cascade on update cascade`). RLS: länkar läses inte alls; medlemskap läses av mottagaren själv och listans ägare; reservationer bara av den som reserverat. Inga skrivningar från klienten, allt går via funktionerna | Ägaren får inte kunna se en reservation, och en ändring av raden får inte misslyckas för att den är reserverad |
| Samling (brief 136) | Policyn "Delade önskelistor för mottagare" (`private.is_wishlist_member`). Raderna följer med via den befintliga policyn "Rader i synliga samlingar" | Mottagaren läser listan och raderna |
| Funktioner (brief 136) | Ägaren: `wishlist_share_link`, `wishlist_rotate_link`, `wishlist_stop_sharing`, `wishlist_members_list`, `wishlist_remove_member`. Mottagaren: `wishlist_join(token)` → `joined` · `already` · `owner` · `guest` · `invalid`, `wishlist_leave`, `wishlist_state` (antal per rad, aldrig vem), `wishlist_reserve` → `ok` · `taken` · `unavailable` · `denied` (sätter det egna antalet, låser raden), `wishlist_unreserve` och `wishlists_shared_with_me` (för Delat med mig). Webben: `shared_wishlist(token)`, öppen för anon, `null` för okänd eller återkallad länk. Alla security definer med användaren ur JWT:n | Ägaren och den som inte är mottagare får samma svar som för en lista som inte finns |
| Notiser (brief 136) | `notifications (user_id, type, payload jsonb, created_at, read_at)`, typerna `wishlist_item_removed` · `wishlist_quantity_reduced` · `wishlist_size_changed` · `wishlist_deleted`. Bara egna rader läses, och bara `read_at` kan ändras. Skrivs av triggrar på `collection_items`, `collections` och `auth.users` (before delete, så att ägarens namn finns kvar när kontot raderas) | Den som reserverat får veta, ägaren märker inget |
| Ihopslagning (brief 136) | `merge_guest` stoppar (55000) om gästen har medlemskap, reservationer, notiser eller en delad lista. Gäster kan inte få sådana rader, så det ska aldrig hända | Hellre ett tydligt fel än att något tappas tyst |
| Apple-token (brief 147) | `private.apple_tokens (user_id pk → auth.users on delete cascade, refresh_token, created_at, updated_at)`, RLS utan regler, inga rättigheter för klienter. `public.save_apple_token(p_user, p_token)` (skriver över) och `public.get_apple_token(p_user)`, bara `service_role`. Edge Function `apple-token` växlar Apples `authorizationCode` efter inloggningen (sub i Apples `id_token` måste vara kontots Apple-identitet); `delete-account` läser token före raderingen och återkallar efter (`apple`: `revoked` · `not_revoked` · `none`). | Krav i App Store 5.1.1(v). Klienthemligheten (ES256) skapas per anrop ur secrets `APPLE_TEAM_ID`, `APPLE_KEY_ID` och `APPLE_PRIVATE_KEY` |

Hjälp- och triggerfunktioner ligger i schemat `private`, som inte nås via API:t.

---

## Del 2 — Inloggning (steg C)

### Beslut (Daniel, 2026-12-02)

1. **Anonymt konto från första start.** Varje installation loggas in anonymt i Supabase. "Logga in" betyder att man kopplar Apple eller e-post till samma konto (manuell länkning, beta i Supabase). Användar-id är detsamma före och efter. All användardata (sparat, samlingar, önskelistor, följningar) ligger i Supabase för alla. RLS skiljer anonym och permanent via `is_anonymous` i JWT:n där det behövs.
2. **Inloggningssätt:** Sign in with Apple (native: `expo-apple-authentication` + `signInWithIdToken`) och e-post med engångskod (`signInWithOtp` / `verifyOtp`, inte länk). Ingen Google och inga lösenord i 0.5. Egen SMTP krävs (den inbyggda skickar 2 mejl i timmen). **Risk att verifiera först i kodbriefen:** att `linkIdentity` med Apples id-token fungerar i supabase-js.
3. ~~**Inget kräver konto i 0.5** utom att göra en samling publik. En mjuk fråga visas i Sparat efter första sparade produkten eller listan (kan stängas).~~ **Ändrat 2026-12-02 (brief 91):** en gäst kan bläddra, söka, använda dialogen, spara produkter (bokmärket), följa varumärken, butiker, samlingar och områden, och klicka vidare. **Konto krävs** för egna samlingar och önskelistor, för att följa personer och för allt publikt (senare även kommentarer, följarförfrågningar och delade önskelistor). Skälet är att det som är personligt och kan synas för andra ska ha ett riktigt namn bakom sig, som Prisjakts listor. Försöker en gäst göra något av det öppnas inloggningsarket. Den mjuka frågan i Sparat tas bort. Raden för inloggning ligger överst i Profil.
4. **Gäst som loggar in på ett befintligt konto: ihopslagning utan fråga.** Sparat och följningar läggs ihop utan dubbletter, gästens listor läggs till (vid namnkrock får listan suffixet " 2"), och gästkontot tas bort. Det som ligger i AsyncStorage i dag importeras en gång till det anonyma kontot, sedan tas nycklarna bort.
5. **Profilen skapas automatiskt.** Namnet tas från Apple (sparas första gången, eftersom Apple bara skickar det då) eller från delen före @. Handle genereras och visas först när något görs publikt, och bekräftas då en gång. Handle byggs aldrig på Apples relay-adress. Avatar = initial. Publik profil är av som standard.
6. **Förvalt följda sätts i databasen när ett konto skapas** (flaggan `default_followed` + en trigger) och ersätter `lib/db/dummy.ts`. I 0.5: Kroonas samlingar som i dag, inga områden. Följarsiffrorna är fortsatt dummy. Vid release ersätts detta troligen av onboardingen (se `spec-forslag.md` H).
7. **Radera konto:** Profil → Inställningar → Konto → Radera konto, med bekräftelse. Edge Function `delete-account` läser användaren ur JWT:n (tar aldrig emot ett id), återkallar Apple-token och tar bort användaren i Auth. Profil, listor, sparat och följningar tas bort via `ON DELETE CASCADE`. Klick och konverteringar behålls med `user_id = null` (`ON DELETE SET NULL`). Apples `authorizationCode` växlas mot en refresh-token vid inloggningen och sparas i en privat tabell, så att den kan återkallas. **Ändring 2026-12-02 (brief 90):** återkallelsen av Apple-token, och att spara `authorizationCode`, görs i steg F (telefonbygge). Den kräver Apple Developer-kontot och behövs först vid granskningen i App Store. Radera konto finns i Inställningar → Konto (brief 90). **Byggt 2026-12-22 (brief 147):** appen skickar `authorizationCode` till Edge Function `apple-token` efter inloggningen (och efter en eventuell ihopslagning), utan att inloggningen väntar. Token sparas i `private.apple_tokens`. `delete-account` återkallar efter raderingen; ett fel hos Apple stoppar aldrig raderingen. Gick det inte (eller saknas token, som för konton från före brief 147) visar appen en dialogruta om att ta bort Kroona hos Apple under Inställningar › ditt namn › Logga in med Apple.
8. **Logga ut** visas bara för permanenta konton (gäster ser "Radera mina data"). Utloggning ger ett nytt anonymt konto, tom cache och förvalt följda igen, och rensar arkivet på enheten (det står i bekräftelsen).
9. **AI-proxyn får ett tak per användare och dygn** (alla har en JWT).

### Fas 1 eller före publik release
CAPTCHA/Turnstile för anonyma konton · städning av gamla anonyma konton · Google · Apple på Android · onboardingen · synk av arkivet (**före publik release**) · riktiga publika profiler och följarsiffror · inloggning till portalen.

### Daniel gör
Apple Developer-konto och .p8-nyckel för Sign in with Apple · SMTP-tjänst och SPF/DKIM på kroona.com.
