# Brief 137: delade önskelistor, del 2 (appen)

*Från Claude (designtråden), 2026-12-18. Databasen är byggd och provad (brief 136 med tillägg; db:verify grön). Design i `wireframes.md` §11a–d, beslut i `spec-forslag.md` K, data i `fas05-datamodell.md` › Delade önskelistor. Fas 0.5, före lansering. Del 2 av fyra: webbsidan är 138 och länken genom installation är 139.*

**Mål:** hela flödet i appen. Ägaren delar och anger önskemål. Mottagaren öppnar länken, får listan under "Delat med mig", reserverar och får notiser. Allt ska gå att prova i Expo Go med en länk till appens eget schema.

## Läs först
- `wireframes.md` §11a–d (texterna står där och används ordagrant), §2 (Samlingsdetalj), §8 (Sparat, segmentet Samlingar | Önskelistor) och §8b (Spara i …).
- `docs/briefs/136-rapport.md`: de färdiga funktionerna, deras svar och de beslut som togs där (`wishlists_shared_with_me`, fyra svar från `wishlist_reserve`, att ett nytt anrop ersätter reservationen, `guest` utan listans id och `null` för okänt token).
- Befintligt: `app/collection/[id].tsx`, `app/(tabs)/saved.tsx`, `components/saved/*`, `hooks/useUserCollectionMenu.ts`, `lib/db/userData.ts` och `userHooks.ts`, `Sheet`, `Snackbar`, `AnchoredMenu`, `ProductCard` och `ProductCardText`, `FilteredProducts` och `useProductFilters`, inloggningsarket och `app/notifications.tsx` med `NotificationsContext` (dummy i dag).

## Gör
Bygg i den här ordningen och committa efter varje del när tsc och Metro är gröna.

### 1. Länk och schema
- Sätt `scheme: "kroona"` i `app.json`. Det saknas i dag (teknisk skuld i plan.md).
- Lägg till routen `app/o/[token].tsx`. Den nås via `kroona://o/<token>` nu och via `https://kroona.com/o/<token>` när universal links finns (139). Skärmen är bara en väg in och ritar själv bara en laddningsvy.
- Skapa en hjälpare som bygger delningslänken: `https://kroona.com/o/<token>` (det är adressen som delas). I utvecklingsläget ska det dessutom gå att öppna `kroona://o/<token>` och kopiera den från Hantera delning, så att flödet kan provas innan 139 finns.

### 2. Dela (ägaren), §11a
- **Ingångar:** Dela i önskelistans ⋯, Dela i radens meny i Sparat och pillen **Dela** i heron bredvid Hitta fler. För vanliga samlingar är Dela kvar som platshållare.
- **Sheet "Dela önskelista":** första gången används texten, Dela länk (systemets delning via `Share`) och Kopiera länk (snackbar) från §11a.1. Länken hämtas med `wishlist_share_link`.
- **Hantera delning** (samma sheet när det finns en länk):
  - Mottagarna hämtas från `wishlist_members_list`, med avatar (brief 123), namn och ⋯ med Ta bort (`wishlist_remove_member`).
  - Rubriken är "Delad med N", eller "Ingen har öppnat länken än".
  - Där finns Dela länk och Kopiera länk.
  - **Skapa ny länk** och **Sluta dela** har bekräftelsetexterna från §11a.2. Sluta dela använder `wishlist_stop_sharing`.
- **Raden och heron:** raden i Sparat visar "Önskelista · N produkter · Delad" och heron "Önskelista av dig · delad med N", när det finns minst en mottagare eller en aktiv länk.
- **Ingen reservation hos ägaren:** ägarens vy får aldrig visa något som beror på reservationer. Ägarens kod anropar aldrig `wishlist_state`.

### 3. Önskemål per rad, §11b
- **Var:** långt tryck eller ⋯ på en produkt i den egna önskelistan ger ett nytt val, **Önskemål**.
- **Sheet:**
  - Storlek visas som pillar från produktens varianter, bara när det finns fler än en. "Valfri" är förvalt.
  - Antal är en stegare 1–10.
  - Anteckningen är ett fält på högst 140 tecken.
  - Spara skriver till `collection_items`.
- **Kortet:**
  - Önskemålen visas under priset, till exempel "M · 2 st · helst den mörka".
  - Har produkten flera storlekar och ingen är vald, får ägaren se "Välj storlek" som tryckbar text.
  - Lägg önskemålen i `ProductCardText` som en valfri rad, så att den följer båda storlekarna på kortet.
- **Spara i …** ändras inte.

### 4. Ta emot, §11c
`app/o/[token].tsx` anropar `wishlist_join(token)` och svarar på varje status:
- **`joined` och `already`:** ersätt skärmen med den delade listan (punkt 6). Vid `joined` visas snackbaren från §11c.2.
- **`owner`:** öppna den egna önskelistan.
- **`guest`:**
  - Visa listan i läsläge via `shared_wishlist(token)`, med kort och önskemål men inga reservationer.
  - Raden "Logga in för att reservera" öppnar inloggningsarket.
  - Tokenen sparas lokalt (AsyncStorage) så länge inloggningen pågår.
  - Efter inloggningen anropas `wishlist_join` igen, och man landar i listan, inte på Hem.
  - Gäller även när en gäst slås ihop med ett befintligt konto (`merge-guest`).
- **`invalid`:** visa texterna från §11c.5, utan namn.
- **Fel i nätverket:** "Det gick inte att öppna listan" och "Försök igen".

### 5. Delat med mig i Sparat, §11c.7–8
- **Var:** i segmentet Önskelistor ligger de egna listorna först. Sedan kommer underrubriken **Delat med mig**, och bara när det finns någon delad lista. Den hämtas med `wishlists_shared_with_me()`.
- **Rad:** mosaik, listans namn och "Från <namn> · N produkter". Både rad- och kortvyn ska fungera.
- **Tomläge:** "Inga önskelistor än" visas bara när båda delarna är tomma. "+" skapar som förut en egen önskelista.
- **Menyn** (⋯ och långt tryck) har två val:
  - **Dela** delar samma länk med systemets delning. Mottagaren har inte tokenen, så hämta den via en ny läsfunktion eller via `wishlists_shared_with_me` om den kan ge den. Kan inte någon av dem det, utelämna Dela och skriv varför i rapporten.
  - **Lämna listan** har bekräftelsen "Dina reservationer tas bort." och anropar `wishlist_leave`.

### 6. Den delade listan och reservationer, §11d
- **Samlingsdetalj för en delad önskelista:**
  - Heron har raden "Önskelista av <namn>" med gåva, tryckbar till profilen om den är publik. Ingen Följ.
  - Raden från §11d.1 står en gång under heron.
  - ⋯ har samma två val som i punkt 5.
- **Vy:** en kolumn är förvald (ProductCard L), och vyväljaren finns kvar. Filter och sortering fungerar som i egna listor, plus snabbvalet **Ledig** först.
- **Läge per produkt** under önskemålen, med lägen och texter från §11d.3:
  - Ledig
  - Reserverad av dig, med Ångra
  - Reserverad, med nedtonad bild
  - "1 av 3 reserverade" och "Du har reserverat 2"

  Lägena hämtas med `wishlist_state` och läggs i en egen komponent som kortet tar emot, inte inne i ProductCard.
- **Reservera:**
  - Sheeten med texten från §11d.4 har antal bara när fler än en är lediga.
  - Den anropar `wishlist_reserve`.
  - Svaren:
    - `ok` ger snackbaren.
    - `taken` ger texten från §11d.5 och uppdaterar listan.
    - `unavailable` ger "Den säljs inte längre."
    - `denied` ger det allmänna felet.
  - Ett nytt anrop ersätter den egna reservationen, så samma sheet används för att ändra antal.
  - Ångra anropar `wishlist_unreserve`.
- **Produktdetalj** som öppnas från en delad lista får en rad med läget och knappen ovanför "Köp hos". Skicka med listans id som parameter. Köp fungerar som vanligt.
- **Säljs inte längre** visas som i brief 111, utan Reservera.
- **Uppdatering:** ladda om när skärmen får fokus och vid pull-to-refresh. Inget realtidsabonnemang i den här briefen.

### 7. Notiser från tabellen
- `NotificationsContext` läser `notifications` för inloggade riktiga konton.
- **Notiserna om önskelistor** har texterna från §11d.8. Ikonen är `gift`. Tryck öppnar listan, eller visar "Listan finns inte längre" om den är borttagen.
- **Läst och prick:**
  - När Notiser öppnas sätts `read_at`.
  - Pricken på klockan visar olästa från tabellen.
- **Dummynotiserna** behålls för gäster och i dev, och de riktiga ligger först. Om dummyn ska bort helt är ett beslut för senare; skriv det i rapporten.
- **Ingen push.**

## Inte
- Ingen webbsida, ingen `.htaccess` och inga sidor under `.well-known` (138).
- Inga universal links, Android App Links, urklippskontroll eller Install Referrer (139).
- Inget realtidsabonnemang, ingen push.
- Ingen "köpt"-status, och ingen visning av vem som reserverat.
- Ingen ändring i databasen. Om något saknas, till exempel tokenen för Dela hos mottagaren:
  - skriv en minimal migration och kör den inte,
  - lista kommandona i rapporten,
  - lägg till kontroller i db:verify.

  Ägaren får fortfarande aldrig se något om reservationer.

## Kontroll
- tsc, Metro och db:verify ska vara gröna.
- Testlista för Daniel i Expo Go med två konton, ägare och mottagare: Maja, Oskar och Sara från seeden, eller två riktiga konton. Den ska minst täcka:
  1. Ägaren delar och kopierar `kroona://`-länken i dev. Mottagaren öppnar den och listan hamnar under Delat med mig.
  2. Ägaren öppnar sin egen länk och ser sin lista utan reservationer.
  3. En gäst öppnar länken, loggar in och landar i listan.
  4. Reservera, ändra antal, Ångra. Den andra mottagaren ser "Reserverad", men ägaren ser ingenting.
  5. Två mottagare reserverar samma rad med antal 1 nästan samtidigt. Den ena får texten från §11d.5.
  6. Ägaren tar bort en reserverad produkt, sänker antalet och byter storlek. Mottagaren får rätt notiser, och ägaren märker inget.
  7. Skapa ny länk: den gamla länken ger "fungerar inte längre". Sluta dela: listan försvinner hos mottagaren.
  8. Lämna listan.
  9. Önskemål: storlek, antal och anteckning visas för både ägare och mottagare.
  10. Ljust och mörkt tema och Minska rörelse.

## Docs
- `wireframes.md` §11: byt ⬜ mot ✅ för det som är byggt, och skriv ned avvikelser.
- `designsystem.md`: de nya komponenterna (läge per produkt, sheeten Önskemål, sheeten Dela).
- `ia-karta.md`: raderna för Dela, Önskemål och Delad önskelista.
- `plan.md`: del 2 är klar. Flytta också "`app.json` saknar `scheme`" från teknisk skuld till klart.

Rapport: `docs/briefs/137-rapport.md`.
