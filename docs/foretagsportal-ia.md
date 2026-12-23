# Kroona — Företagsportal, informationsarkitektur

*Status 2026-11-30: utkast, väntar på Daniels genomgång. Samma stil som `ia-karta.md`. Förs in där som ett eget avsnitt när den är godkänd.*

*Underlag: spec-forslag D (två gränssnitt, all administration i webbportalen, vem som får ändra vad), `fas05-datamodell.md` (1a–1c), idebank v7 (handlarverktyget är validering, insikter säljs senare), research v24 (Prisjakts Business Center som referens), Spec v1.19 §8.*

**Fas:** portalen är **Fas 1**. Inget av den byggs i 0.5. Vad 0.5 gör i stället står sist i dokumentet.

**Statuskoder:** ⬜ Ej byggd (allt i det här dokumentet). Fas-taggar: **Fas 1** · **Fas 1+** (efter första riktiga återförsäljaren) · **Senare** (insikter som säljs, enligt idebank v7).

---

## Grundprinciper

- **En webbportal för alla företag**, och Kroonas egen administration som en extra roll i samma portal (D1). Ingen administration i konsumentappen (D2).
- **Det man ser beror på vad organisationen är**, inte på en vald kontotyp. En organisation som äger ett varumärke ser producent-delen. En som har en produktfil ser återförsäljar-delen. J.Lindeberg ser båda.
- **Butikens data rättas i butikens fil.** Portalen visar status och fel men låter inte butiken ändra pris, lager eller länk för hand (D3).
- **Varumärkets ägare får berika produkten.** Ingen annan företagsroll får ändra den (D3).
- **Varje sida som syns i appen har en förhandsvisning**: "Så här ser det ut i Kroona".

## Navigationen

```
Kroona företag
├─ Översikt
├─ Företaget            Profil · Hållbarhet · Användare · Avtal och fakturor
├─ Varumärken           (producent)   Mina varumärken · Produkter
├─ Försäljning          (återförsäljare)   Produktfil · Erbjudanden · Spårning · Klick och köp
├─ Samlingar
└─ Kroona-admin         (bara Kroona)
```

---

## Gemensamt för alla företag

| Skärm | Syfte | Kopplar till | Fas |
|---|---|---|---|
| **Logga in / inbjudan** | E-post och lösenord eller magisk länk. Nya användare kommer via inbjudan från en admin i organisationen, eller via ansökan som Kroona godkänner. | Organisationsväljare | Fas 1 |
| **Organisationsväljare** | För den som tillhör flera organisationer (t.ex. byrå, D4). Visas bara då. | Översikt | Fas 1 |
| **Översikt** | Startsidan. Visar bara det som gäller organisationen: senaste inläsningen av produktfilen och antal fel, klick och köp senaste 30 dagarna, provision per status, produkter som väntar i matchningskön. Allt är länkar vidare. | Produktfil, Klick och köp, Produkter | Fas 1 |
| **Profil** | Namn, logga, beskrivning, värdegrund, butiker och orter, kontakt. Redigeras fritt (D3). Förhandsvisning av butikssidan. | Förhandsvisning | Fas 1 |
| **Hållbarhet (företaget)** | Index, certifikat ur Kroonas register, egna initiativ. Förhandsvisning visar "Ej redovisat" om fälten är tomma (B1) och "Så räknar vi". | Förhandsvisning | Fas 1 |
| **Användare** | Bjud in, ta bort, roll admin eller medlem. | — | Fas 1 |
| **Avtal och fakturor** | Organisationsnummer och faktureringsuppgifter. Avtalsvillkor som läsbar text: provisionssats och returperiod (ändras bara av Kroona-admin). Fakturor och betalstatus. | Klick och köp | Fas 1 (villkor), fakturor Fas 1+ |
| **Samlingar** | Företagets egna samlingar: skapa, namnge, omslag, handplockade produkter eller en regel (t.ex. "allt i stil Skandinavisk"), publicera eller dölja. Bara produkter som organisationen säljer eller äger varumärket till kan läggas till. | Förhandsvisning | Fas 1 |
| **Förhandsvisning** | Butikssidan, varumärkessidan eller en samling som konsumenten ser den. | — | Fas 1 |

---

## Producent (organisationen äger minst ett varumärke)

| Skärm | Syfte | Kopplar till | Fas |
|---|---|---|---|
| **Mina varumärken** | Lista över ägda varumärken. Knappen **Gör anspråk på ett varumärke** söker bland oägda varumärken och skickar en begäran som Kroona-admin verifierar (D5). | Varumärkessida, Kroona-admin › Varumärken | Fas 1 |
| **Varumärkessida** | Beskrivning och logga. Förhandsvisning. | Förhandsvisning | Fas 1 |
| **Produkter** | Alla produkter under organisationens varumärken, oavsett vem som säljer dem. Filter: saknar bild, saknar beskrivning, saknar hållbarhet, väntar i matchningskön. | Produktdetalj (portal) | Fas 1 |
| **Produktdetalj (portal)** | Produktens fält med **källa per fält** (från egen fil, från en återförsäljare, låst av Kroona). Ägaren kan berika: beskrivning, bilder, material, tillverkningsland, hållbarhet. En ändring här går före återförsäljarnas data (1b, rangordning). Fält som Kroona har låst visas låsta med orsak. Listan "Säljs hos" visar butiker, pris och lager, som i appen. | Kroona-admin (låsta fält) | Fas 1 |
| **Hållbarhet per produkt** | Index och certifikat per produkt. Märks som självrapporterat. DPP-koppling när den finns. | — | Fas 1 (självrapporterat), DPP Fas 1+ |
| **Insikter om varumärket** | Hur varumärket syns och klickas i Kroona, jämfört med kategorin. | — | Senare (idebank v7: insikter säljs när handlaren redan är med) |

---

## Återförsäljare (organisationen har en produktfil)

| Skärm | Syfte | Kopplar till | Fas |
|---|---|---|---|
| **Produktfil** | Lägg till eller byt filadress. Samma fil som till Prisjakt eller Google (inget eget format). Knappen **Testa filen** läser den utan att publicera och visar vad som skulle hända. Lista över senaste inläsningarna: tid, nya, uppdaterade, utgångna, fel. | Fel och varningar | Fas 1 |
| **Fel och varningar** | Per rad: vad som är fel, vilket fält, och hur det rättas **i filen**. Grupperat efter feltyp ("12 rader saknar bild"). Varningar som inte stoppar raden, t.ex. okänd kategori. | Produktfil | Fas 1 |
| **Erbjudanden** | Allt butiken säljer i Kroona: produkt, variant, pris, lager, status (aktiv, utgången, fel), vilken produkt erbjudandet kopplats till. Inget går att redigera. Knappen **Fel produkt?** skickar en rapport till Kroonas matchningskö. | Kroona-admin › Matchningskö | Fas 1 |
| **Spårning** | Installationsguide per plattform: Shopify, WooCommerce, Custom (spec §6). Butikens API-nyckel. Knappen **Testa spårningen** gör ett testklick och väntar på ett testköp. Visar kommersiellt läge: direkt eller via nätverk (D5). | Klick och köp | Fas 1 |
| **Klick och köp** | Klick, köp, ordervärde och provision per status (Pending, Confirmed, Cancelled, Paid). Per order: datum, belopp, status och historik. Export. | Avtal och fakturor | Fas 1 |
| **Attributionslogg** | Vilka andra nätverk som var aktiva vid ett köp och varför de inte vann (spec §7–8). | Klick och köp | Fas 1+ |
| **Byt till direktavtal** | För butiker som kommer via ett nätverk. Visar stegen: verifiera ägarskap → direktfil och spårning → parallell inläsning → byt länkar → stäng nätverket (D5). Kroona-admin driver stegen, butiken ser var man är. | Spårning, Produktfil | Fas 1+ |
| **Insikter om sortiment och pris** | Placering och pris jämfört med andra butiker för samma produkt (jfr Prisjakts sortimentsanalys). | — | Senare (säljs, idebank v7) |

---

## Kroona-admin (superadmin)

| Skärm | Syfte | Kopplar till | Fas |
|---|---|---|---|
| **Översikt** | Hela systemet: inläsningar som misslyckats, antal fel, matchningskön, okända kategorier, avvisade köprapporter, klick och köp. | Alla nedan | Fas 1 |
| **Organisationer** | Skapa, ändra, dölja. Profiltyp, kommersiellt läge (nätverk eller direkt, aldrig båda), avtal (provisionssats, returperiod), nätverksprogram. Logga in som organisationen för support (loggas). | Användare, Källor | Fas 1 |
| **Varumärken** | Skapa, byta namn, **slå ihop dubbletter** och hantera alias (olika stavningar i filer). **Verifiera ägarskap** när ett företag gjort anspråk. | Mina varumärken (producent) | Fas 1 |
| **Källor och inläsningar** | Alla källor, status, kör om, loggar per rad. | Produktfil (butik) | Fas 1 |
| **Matchningskön** | Förslag sida vid sida: bilder, namn, varumärke, färg, pris, likhetspoäng. Val: Samma produkt, Olika produkter, Dela. Även rapporter från butiker ("Fel produkt?"). | Produkter | Fas 1 |
| **Kategorimappning** | Okända kategorier från filerna, per källa. Koppla till Kroonas kategoriträd. Gäller sedan alla rader med samma värde. | Taxonomi | Fas 1 |
| **Taxonomi** | Kategoriträd, stilar och områden. Bara Kroona äger dem. | Kategorimappning | Fas 1 |
| **Produkter** | Sök vilken produkt som helst. Se källa per fält. Rätta och **lås** fält med orsak. Se varningar när en källa säger något annat än låset. Dölj produkt. Markera utvald. | Matchningskön | Fas 1 |
| **Redaktionella samlingar** | Kroonas egna samlingar, samma verktyg som företagens. | Samlingar | Fas 1 |
| **Köp och provision** | Alla konverteringar, avvisade rapporter med orsak, markera Paid. | Organisationer | Fas 1 |
| **Rapporter** | ✅ Byggd (brief 145, `/rapporter`). Rapporter från appen om profiler och samlingar, grupperade per mål, nyast först, filter Öppna / Hanterade. En rapport visar innehållet (profil: namn, @handle, avatar, omslagsbild, bio, kanaler; samling: namn, beskrivning, omslag, de första produkterna), alla rapporter med orsak och text, och åtgärderna **Avfärda**, **Dölj** per del (bio, profilbild, omslagsbild, visningsnamn) eller hela samlingen, och **Visa igen** för en dold samling. **Pausa kontot** (brief 149) på en profil, och för ägaren på en samling: bekräftelsen "Pausa kontot? Profilen och samlingarna döljs för andra och personen kan inte publicera. Personen får en notis. Dölj olämpliga bilder för sig." med en frivillig anteckning (högst 500 tecken, syns bara i portalen); rapporterna blir åtgärdade. **Häv pausen** på samma ställe. Fliken **Pausade**: namn, @handle, sedan när, av vem, anteckning och Häv pausen. En Kroona-admin och det egna kontot kan inte pausas. **Finns inte än** (idébanken): varningar och permanent avstängning. | Konsumentkonton | 0.5 (före release) |
| **Nätverk** | Kopplade nätverk och program, import av transaktioner, matchning mot klick. | Organisationer | Fas 1+ |
| **Statistik** | Från Kroonas klicklogg och nätverkens rapporter. | — | Fas 1 |
| **Konsumentkonton** | Sök konto för support, radera på begäran. | — | Fas 1 |

---

## Utan portal i 0.5

Det mesta som portalen ska göra behövs i 0.5 i en enkel form. Så löses det:

| Behov i 0.5 | Lösning | Steg |
|---|---|---|
| Skapa organisationer, varumärken, avtal | Seed-skript i repot, går att köra om | B |
| Läsa in testbutikens fil | Inläsningsskript (Edge Function) som körs med en knapp eller ett par gånger om dagen. Resultat och fel i en tabell | D |
| Se fel per rad | Tabellen med inläsningsresultat i Supabase Studio | D |
| Matchningskön, kategorimappning, lås | Direkt i tabellerna i Supabase Studio | D |
| Testbutikens API-nyckel | Skapas i seed-skriptet | E |
| Se klick och köp, markera Paid | Supabase Studio | E |
| Testa köpkedjan | Testbutiken på Loopia (`testbutik.kroona.com`) | E |

Om något av detta blir för krångligt i Studio är Kroona-admins **Matchningskö** och **Källor och inläsningar** de två första skärmarna att bygga, eftersom de används oftast. Men det hör till Fas 1.

---

## Att notera

- **Varumärkesalias** lades till i datamodellen (1a, Varumärke) under arbetet med Kroona-admin. Utan dem blir "J. Lindeberg" och "J.Lindeberg" två varumärken.
- **Teknik och adress (beslut Daniel 2026-12-04):** statisk webbapp i React (Vite) i repots mapp `portal/`, publicerad som filer på Loopia under **`portal.kroona.com`**. Ingen egen server: inloggning, åtkomstregler och adminfunktioner ligger i Supabase (RLS, funktioner för Kroona-admin, Edge Functions). Delar databas och inloggning med appen. När tjänsten växer ur Loopia flyttas den (t.ex. till Next.js på en betald värd); koden är skriven så att det går. Första delen (D4) är Kroona-admin › Källor och inläsningar och Kategorimappning, bara för Daniel.
