# Rapport brief 144b: följa, följförfrågningar och följare

*2026-12-22. tsc och Metro är gröna. Migrationen är skriven men inte körd. Kontrollerna i `db:verify` körs efter migrationen.*

## Kör (Daniel)

```
npx supabase db push --remote --yes
npm run db:verify
```

`db push` kör också din rättelse `20261222093000_generate_handle_fix`, om den inte redan är körd. Den ingår i den här commiten.

## Vad som gjordes

### Databasen (`supabase/migrations/20261222120000_follow_requests.sql`)
- **`follow_requests`:** båda parter kan läsa tabellen, men bara funktionerna skriver i den. Raderna tas bort i cascade när ett konto raderas.
- **`follows`:** en restriktiv regel gör att klienten bara kan följa en publik profil och aldrig sig själv.
- **Läsning:**
  - `profiles` syns för ägaren, för alla om profilen är publik, och för de som följer (`private.viewer_follows`).
  - Samlingar märkta Publik följer samma regel (`private.can_see_profile`).
- **Funktioner:**
  - `follow_person`, `unfollow_person`, `withdraw_follow_request`
  - `follow_requests_list`, `follow_requests_count`
  - `approve_follow_request`, `decline_follow_request`
  - `followers_list`, `remove_follower`
  - `profile_view`
- **Notiser:**
  - `follow_new` skapas av en trigger på `follows`.
  - `follow_request` skapas av en trigger på `follow_requests` och tas bort när förfrågan försvinner, oavsett hur.
  - `follow_accepted` skapas när en förfrågan godkänns.
  - Payload: `user_id`, `name`, `handle`, `avatar_url`.
- **Privat → publik:** en trigger gör väntande förfrågningar till följningar, utan notiser.

### Appen
- **Profildetalj:**
  - Läses med `profile_view`.
  - Knappen har fyra lägen: Följ, Följer, Be om att följa, Förfrågan skickad.
  - Sluta följa en privat profil kräver en bekräftelse: "Sluta följa @x? Profilen är privat. Du behöver be om att följa igen."
  - En privat profil man inte följer visar toppen och raden "Profilen är privat. Be om att följa för att se samlingarna.".
  - Följarsiffran är riktig för riktiga konton, även på den egna profilen.
- **Notiser:**
  - Följnotiserna visas med personens avatar och @handle. Tryck öppnar profilen.
  - En följförfrågan har Godkänn och Neka på raden. Efter Godkänn står "Godkänd"; efter Neka försvinner raden.
- **Integritet:**
  - Raden Följförfrågningar har antalet som värde och visas bara när profilen är privat eller det finns väntande.
  - Raden Följare har antalet som värde.
  - Två nya sidor med listor: Godkänn/Neka respektive Ta bort med bekräftelse.
  - Tomlägen enligt briefen.
- **Siffran:** nya `CountDot` (röd `danger`, vit siffra) syns på Integritet och på Inställningar i panelen. `GroupedRow` har fått `badge`.
- **Vanlig Följ** (kontexten, ProfileCard) går nu via `follow_person`/`unfollow_person`, så notisen och förfrågan blir rätt överallt.
- **Läses om efter en ändring:** profilsidan, personerna, samlingarna, följningarna, listorna och notiserna. Byter man konto eller loggar ut läses personer, samlingar och profilsidor om, eller tas bort ur cachen.
- **`fetchCollections`** litar på RLS. Följare får därför med samlingarna från en privat profil i Samlingsdetalj, med "Samling av <namn>".
- **`fetchPeople`** hämtar de profiler man får se: publika, den egna och privata man följer. Gäster utan användarnamn kommer inte med.

### Docs
- `fas05-datamodell.md`: ny rad i "Tillägg vid bygget", och Följning är ändrad.
- `designsystem.md`: nytt avsnitt §31 (CountDot, notisraden med knappar, FollowPersonRow, Profildetaljens knapp).
- `plan.md`: 144b är byggd.
- `144a-rapport.md`: din rättelse av `rpad` står som fynd.
- `wireframes.md` är inte ändrad.

### `db:verify`, ny del Följa och följförfrågningar (brief 144b)
Testerna täcker hela kedjan:
- **Publik profil:** följs direkt, med notis och riktig följarsiffra. Sluta följa fungerar, och man kan inte följa sig själv.
- **Privat profil:** går inte att följa direkt och tabellen går inte att skriva i direkt. En förfrågan ger notis och en rad i ägarens lista. Dra tillbaka tar bort förfrågan och ägarens notis.
- **Neka:** lämnar inga spår, varken notis eller förfrågan, för den som frågade.
- **Godkänn:** blir en följning. Den som frågade får notisen; ägaren får ingen "följer dig". Följaren ser profilen och samlingen.
- **En utomstående:** ser bara toppen via `profile_view`, men varken raden, samlingen eller följarna.
- **Ta bort följare:** ägaren ser sina följare. Borttagningen är tyst, åtkomsten försvinner, och bara ägaren kan ta bort sina egna följare.
- **Privat → publik:** förfrågningarna blir följningar utan notiser.
- **Publik → privat:** följningarna ligger kvar.
- **Gäst:** kan varken följa eller fråga.

## Beslut jag tog själv
- **Profilsidan läser via en funktion (`profile_view`), och följarna läser via policyerna.** Toppen av en privat profil får alla se, men raden i `profiles` ska aldrig synas för andra än ägaren och följarna. En funktion lämnar ut exakt toppens fält plus tittarens läge. Följarna ser allt ändå, så de får läsa raden via RLS. Då fungerar listor som Följer och "Samling av <namn>" utan särfall.
- **`profile_view` ger också antalet samlingar märkta Publik**, så att "N samlingar" i toppen stämmer även när samlingarna inte syns.
- **Godkänn ger ingen "följer dig" till ägaren**, eftersom hen själv godkände. Dämpningen sker med en inställning per transaktion (`kroona.follow_quiet`), som också används vid privat → publik.
- **"Följer dig" ersätter en tidigare notis från samma person**, så att följ, sluta, följ inte ger flera. Att sluta följa tar inte bort notisen.
- **Inga följnotiser till påhittade personer eller gäster.** En gäst med notiser kan inte slås ihop (`merge_guest`), och det går inte att följa en gäst (`followable`).
- **Ett nekande syns inte för den som frågade:** knappen går tillbaka till Be om att följa när sidan läses om.
- **Bekräftelse bara när man slutar följa en privat profil.** I dag finns ingen bekräftelse för att sluta följa, och briefen bad om texten för det privata fallet.
- **Nya texter för privat profil:**
  - Hjälptexten under växeln: "Bara du och dina följare ser dina samlingar märkta Publik. Andra ser namn, bild och bio och kan be om att följa dig."
  - Raden på den egna profilen: "Din profil är privat. Bara du och dina följare ser samlingarna."
  - De gamla texterna sa "bara du", vilket inte längre stämmer.
- **Ingen siffra på själva raden Följförfrågningar:** där står antalet som värde. Siffran står på Integritet och Inställningar, som i briefens §4.
- **Antalet för siffran läses ur listan** (`follow_requests_list`), så att siffran och listan alltid stämmer. `follow_requests_count` finns och testas men används inte i appen.
- **Godkänn och Neka i listorna och i notiserna** tar bort raden (eller visar Godkänd) direkt och lägger tillbaka den om det inte gick.
- **I Notiser läses listan inte om direkt efter ett svar**, eftersom databasen tar bort förfrågans notis och "Godkänd" annars inte hann synas. Nästa gång Notiser öppnas är raden borta.

## Fynd
- **Fel i min migration, rättat av Daniel i `20261222120000_follow_requests`:** migrationen skapade `private.real_user()` en gång till, men den finns redan sedan `20261218100000_shared_wishlists`. Daniel tog bort den dubbla definitionen (en kommentar står kvar) och körde migrationen. Committad med brief 145.
- **Fel i min migration, rättat av Daniel (`20261222130000_profile_view_fix`):** `profile_view` krävde handle eller slug även när profilen slogs upp på id. Ett konto som är riktigt från början (t.ex. `db:verify`s testkonton, skapade direkt i Auth) har inget handle, så funktionen gav null och kontrollerna som läser profilen föll. Rättelsen tar bort kravet; reglerna för `can_see` är desamma. Committad med brief 145, och brief 145 bygger vidare på den rättade versionen.
- **Följ i flödet:** flödet "från personer du följer" (`signal_summaries`) räknar fortfarande bara de påhittade personerna (via `slug`). Riktiga personer man följer syns inte i flödet. Det är utanför briefen.
- **Siffror för andras samlingar:** `collection_summaries` (security definer) räknar alla samlingar märkta Publik oavsett ägarens profil. Den svarar bara på slugs man redan har, så den visar inga samlingar. Det var så redan före den här briefen.
- **Gamla notiser när ett konto raderas:** notiser som nämner ett raderat konto ligger kvar hos mottagaren. Ett tryck visar då "Personen finns inte". Samma sak gäller önskelistornas notiser.

## Teststeg (Expo Go, två riktiga konton, efter migrationen)
1. Nå den andras profil via en delad önskelista (Önskelista av <namn>).
2. Följ en publik profil. Den andra får notisen "<namn> följer dig", och siffran ökar.
3. Gör profilen privat. Hos den andra: Följer ligger kvar. Sluta följa ger frågan med "Du behöver be om att följa igen."
4. Be om att följa och sedan Förfrågan skickad (tryck igen för att dra tillbaka; ägarens notis försvinner). Be igen.
5. Neka. Det kommer ingen notis, och knappen blir Be om att följa när sidan läses om.
6. Be igen och godkänn, en gång från notisen och en gång från Integritet › Följförfrågningar. Den som frågade får "<namn> godkände din förfrågan" och ser samlingarna.
7. Gå till Integritet › Följare › Ta bort. Bekräftelsen visas, inget märks hos den andra, och samlingarna försvinner för hen.
8. Byt till publik med en väntande förfrågan. Den som frågade följer nu, och ingen notis skickas.
9. Siffran syns på Integritet och på Inställningar i panelen och försvinner när förfrågningarna är besvarade.
10. Gör om stegen i ljust och mörkt tema.
