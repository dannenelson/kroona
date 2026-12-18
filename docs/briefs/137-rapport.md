# Rapport brief 137 — Delade önskelistor i appen

## Du behöver köra
En ny migration (inte körd). Behövs för att ägaren ska se om listan är delad och hur många mottagare den har. Hantera delning fungerar också utan den, men då visar raden och heron inte "Delad".

```
npx supabase db push --remote --yes
npm run db:verify
```

Efter migrationen ska raden "wishlist_sharing" i db:verify gå från ⚠️ till ✅.

## Vad som gjordes
Sju commits, en per del, alla pushade. tsc och Metro var gröna före varje commit.

1. **Länk och scheme** (`5497371`):
   - `scheme: "kroona"` i app.json.
   - Routen `app/o/[token].tsx`.
   - `lib/wishlistLink.ts` med `wishlistShareUrl` (`https://kroona.com/o/<token>`) och `wishlistAppUrl` (applänken).
   - Ny dependency `expo-clipboard`.
2. **Dela, §11a** (`a068fce`):
   - Sheeten Dela önskelista, med vyn första gången och Hantera delning.
   - Tre ingångar: ⋯, raden i Sparat och pillen Dela i heron.
   - "Önskelista · N produkter · Delad" och "Önskelista av dig · delad med N".
   - Migrationen `20261219090000_wishlist_sharing_status.sql` (`wishlist_sharing()`), med en kontroll i `scripts/verify-wishlists.ts`.
   - I dev finns länkarna Kopiera appens länk och Öppna appens länk.
3. **Önskemål, §11b** (`217726b`):
   - Sheeten Önskemål med storlek, `QuantityStepper` och anteckning.
   - Önskemålsraden i `ProductCardText`, och "Välj storlek" för ägaren.
   - Menyvalet Önskemål på långt tryck och på ⋯.
   - Skärmen ger korten sina tillägg via `CardExtras` i `ProductList`.
4. **Ta emot, §11c** (`7e76639`): `o/[token]` anropar `wishlist_join` och hanterar varje svar:
   - **joined / already:** landar i den delade listan. Vid joined visas snackbaren "**<lista>** finns nu under Delat med mig · Visa", och Visa öppnar Sparat › Önskelistor.
   - **owner:** öppnar den egna listan.
   - **guest:** `GuestWishlist`, ett läsläge via `shared_wishlist`, med "Logga in för att reservera".
   - **invalid:** "Länken fungerar inte längre".
   - **Nätfel:** "Det gick inte att öppna listan" med Försök igen.
   - Under en gästs inloggning sparas länken i AsyncStorage. Efter inloggningen anropas join igen, och man landar i listan. Det gäller även ihopslagning.
   - Stängs appen mitt i inloggningen öppnar `PendingWishlistJoin` länken vid nästa start. Det gäller i högst en timme.
5. **Delat med mig, §11c.7–8** (`45d23e4`):
   - Underrubriken och raderna i Sparat › Önskelistor, i både rad- och kortvy.
   - Raden visar "Från <namn> · N produkter".
   - Menyn har Dela och Lämna listan (`hooks/useSharedWishlistMenu.ts`).
6. **Delad lista och reservationer, §11d** (`9141537`):
   - Samlingsdetalj för mottagaren:
     - "Önskelista av <namn>" med gåva, tryckbar till profilen om den är publik.
     - Raden om vem som ser reservationer.
     - ⋯ med Dela och Lämna listan.
     - En kolumn som förval.
     - Snabbvalet Ledig.
   - `ReservationState` per kort. Bilden tonas ned när allt är reserverat av andra.
   - `ReserveStep` med svaren från `wishlist_reserve`. Ångra anropar `wishlist_unreserve`.
   - Raden på Produktdetalj (`WishlistProductRow`, param `wishlist`).
   - Listan läses om när den får fokus och med pull-to-refresh.
7. **Notiser** (`f7345db`):
   - `lib/db/notifications.ts` läser tabellen. Texterna från §11d.8, ikonen `gift`.
   - Tryck öppnar listan, eller visar "Listan finns inte längre".
   - `read_at` sätts när Notiser öppnas, och pricken visar olästa.
   - Dummynotiserna ligger kvar efter de riktiga, för gäster och i dev.

**Docs:**
- wireframes §11: ✅ per avsnitt, med avvikelserna.
- designsystem §30: de nya komponenterna.
- ia-karta: tre rader.
- plan: del 2 klar, och scheme flyttad till klart.

## Kontroller
- tsc: grönt.
- Metro: grönt (export för iOS).
- db:verify: grönt, utom ⚠️ wishlist_sharing som väntar på migrationen.
- **Ägaren läser aldrig reservationer:**
  - `wishlist_state` anropas bara via `useWishlistState(sharedList?.uuid)`.
  - `sharedList` finns bara för listor ur `wishlists_shared_with_me()`, och dit hör aldrig ens egna listor.
  - Samlingsdetalj väljer den egna listan först (`userCollection`). Då är `sharedList` alltid tom för ägaren.

## Beslut jag tog själv
- **Ny migration `wishlist_sharing()`.** Den var oundviklig: ägaren kan inte se om en länk finns utan att skapa en, och kan inte räkna mottagarna utan att lista dem. Funktionen ger bara collection_id, slug, link_active och member_count för de egna önskelistorna, och ingenting om reservationer. Den är kontrollerad i fall 6 i db:verify.
- **Den delade listan använder Samlingsdetalj** (`/collection/<slug>`), som ägarens lista. Ingen ny skärm.
- **Gästens läsläge är en egen vy** (`GuestWishlist`). Gästen kan inte läsa listan i databasen, bara via `shared_wishlist(token)`.
- **Visa i snackbaren efter joined** öppnar Sparat › Mina listor › Önskelistor. Valet hålls nu i `lib/savedListKind.ts`, så att det går att byta även när Sparat redan är monterat.
- **Reservera:** antalet är som mest det som inte andra har reserverat. Har man redan reserverat är det egna antalet förvalt. Samma sheet ändrar antalet, eftersom ett nytt anrop ersätter reservationen.
- **Notiserna:**
  - Rubriken är meningen från §11d.8, och raden under är listans namn.
  - Tiden visas som "09:12" i dag, "I går", och annars som datum.
  - Riktiga notiser hamnar under Idag eller Tidigare efter datum.
- **Dummynotiserna** visas för gäster och i dev (`__DEV__`), efter de riktiga. I en build ser ett riktigt konto bara de riktiga. Deras läst-läge lagras fortfarande inte.
- **Ägarens profil** i heroraden hämtas ur `profiles` (slug, `is_public`). Utan publik profil går raden inte att trycka på.

## Avvikelser
- **Applänken i dev:** Expo Go tar inte emot `kroona://`. Därför är applänken `exp://…/--/o/<token>` i Expo Go och `kroona://o/<token>` i en build (`Linking.createURL`).
- **Heroraden "delad med 0":** visas när listan har en länk men ingen mottagare än. §11a.3 säger inget om noll.
- **"1 st" visas inte** på kortet. Antal visas först från 2.
- **Ingen snackbar** när önskemål sparas.
- **Ta bort mottagare:** sker utan bekräftelse, med snackbaren "<namn> togs bort från <lista>". Skapa ny länk och Sluta dela får egna snackbarer. §11a har inga texter för dem.
- **Ledig står efter Filter-knappen:** Ledig står först bland snabbvalen, men efter Filter-knappen, som alltid står först i filterraden.
- **Raden om reservationer** ("Det du reserverar syns …") visas första gången listan öppnas på telefonen. Det lagras lokalt per lista.
- **Raden på Produktdetalj** står efter Hållbarhet och före Finns begagnad hos / Köp hos, alltså ovanför alla köpsektioner. Den visar listans namn, önskemålen och läget.
- **Lämna listan** ger snackbaren "Du har lämnat <lista>", och man går tillbaka om man står i listan.
- **Gästens läsläge** har en enkel topp (titel, byline, knappen) utan hero-bild.
- **Dela saknas i mottagarens meny** när listan inte har någon aktiv länk, till exempel när ägaren har slutat dela.

## Oklart / Inte provat
- **Inget är provat i Expo Go eller i simulatorn,** bara med tsc, Metro och db:verify.
- **Seedens konton** (Maja, Oskar, Sara) har slumpade lösenord och går inte att logga in med. Testlistan nedan använder därför två riktiga konton, A och B, plus en gäst.
- **Universal links, webbsidan och länken genom installation** ingår inte (brief 138–139). Det gör inte heller realtid, push eller "köpt".
- **`CardExtras` byggs om vid varje ändring** av läget, och ritar då om alla synliga kort. Det bör räcka för listor med några tiotal produkter.

## Testlista (Expo Go, två konton)
Förberedelse:
- Kör migrationen ovan.
- Konto **A** (ägare) på en telefon och konto **B** (mottagare) på en annan, eller logga ut och in mellan dem.
- Skapa en önskelista i A med 3–4 produkter, varav minst en med flera storlekar.

1. **Dela och ta emot:**
   - A: öppna listan › Dela. Du ska se texten för första gången. Tryck **Kopiera appens länk (utveckling)**, längst ned.
   - Skicka länken till B och öppna den i B.
   - B landar i listan med snackbaren "**<lista>** finns nu under Delat med mig · Visa". Visa ska öppna Sparat › Önskelistor, där listan står under Delat med mig som "Från A · N produkter".
   - A: raden ska visa "Önskelista · N produkter · Delad" och heron "Önskelista av dig · delad med 1".
   - A: Dela ska nu visa Hantera delning med B.
2. **Ägaren öppnar sin egen länk:** i A, öppna samma länk. A landar i sin egen lista, utan Reservera och utan läge.
3. **Gäst:**
   - Logga ut i B, så att B blir gäst, och öppna länken.
   - Du ska se läsläget med "Logga in för att reservera".
   - Logga in. Du ska landa i listan, inte på Hem.
4. **Reservera:**
   - B: Reservera en rad. Sheeten visar önskemålen och texten. Snackbaren ska bli "Du har reserverat **<produkt>**".
   - Kortet visar bocken och Ångra.
   - Ändra antal på en rad med antal 3: "1 av 3 reserverade" och "Du har reserverat 1".
   - Ångra.
   - Med ett tredje konto C som mottagare: C ska se "Reserverad" med nedtonad bild.
   - A ska inte se något, och inget i A:s lista ändras.
5. **Samtidigt:** B och C trycker Reservera på samma rad med antal 1 nästan samtidigt. Den ena ska få "Någon hann före. Den är redan reserverad.", och läget ska uppdateras.
6. **Ägaren ändrar:** A tar bort en produkt som B reserverat, sänker antalet på en annan och byter storlek på en tredje (via Önskemål).
   - B ska få tre notiser med gåvoikonen och texterna från §11d.8. Pricken på klockan visas.
   - Notiser tar bort pricken. Tryck på en notis för att öppna listan.
   - A märker ingenting.
7. **Ny länk och sluta dela:**
   - A: Skapa ny länk. Den gamla länken ska ge "Länken fungerar inte längre" när B eller en gäst öppnar den.
   - A: Sluta dela. Listan ska försvinna från Delat med mig i B, efter pull-to-refresh eller när B byter flik och kommer tillbaka.
8. **Lämna listan:** B: ⋯ › Lämna listan. Bekräfta "Dina reservationer tas bort." Listan ska försvinna, och B ska gå tillbaka.
9. **Önskemål:**
   - A: långt tryck eller ⋯ på en produkt › Önskemål. Välj M, antal 2 och "helst den mörka", och spara.
   - Kortet ska visa "M · 2 st · helst den mörka" i både A och B.
   - En produkt med flera storlekar och ingen vald storlek ska visa "Välj storlek" i A, men inte i B.
10. **Tema och rörelse:** gå igenom 1–9 i ljust och mörkt tema. Minska rörelse ska inte ändra något här, utom zoomen till Produktdetalj.

Även:
- Produktdetalj från den delade listan ska ha raden med läget ovanför köpsektionerna.
- En produkt som inte säljs längre ska visa "Säljs inte längre", utan Reservera.
- Snabbvalet Ledig ska bara visa rader med något kvar att reservera.
- Nätfel: slå på flygläge och öppna länken. Du ska se "Det gick inte att öppna listan" och Försök igen.
