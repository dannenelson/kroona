# Brief 144b: följa, följförfrågningar och följare

*Från Claude (designtråden), 2026-12-22. Beslut Daniel 2026-12-22 (`spec-forslag.md` H3, ändrat: före release i stället för Fas 1+). Design i `wireframes.md` §4 (Följa) och §9 (Integritet), redan uppdaterade. Bygger på 144a (profiler nås via användarnamnet). Fas 0.5.*

**Mål:** man kan följa en publik profil direkt och be om att följa en privat. Ägaren av en privat profil godkänner eller nekar, ser och tar bort sina följare. Godkända följare ser de samlingar som är märkta Publik. Följarsiffran är riktig för riktiga konton.

## Läs först
- `docs/wireframes.md` §4 och §9, `docs/spec-forslag.md` H3.
- `docs/briefs/144a-rapport.md`.
- `supabase/migrations/20261201135508_social.sql` (`follows`), `20261201135511_rls.sql` (policyer på `profiles` och `follows`), `20261202105106_guest_limits_private_profiles.sql` (`private.profile_is_public` och samlingspolicyn), `20261218100000_shared_wishlists.sql` (`notifications` och dess typer, triggermönstret).
- `app/profile/[id].tsx`, `app/notifications.tsx`, `components/profile/` (Integritet, panelen), `context/FollowedPeopleContext.tsx`, `lib/db/` för följningar och notiser.

## Regler (gäller)
- **En följning av en person = en rad i `follows`.** Det är samma sak som en godkänd följare. Inga nya statusar på `follows`.
- **Publik profil:** Följ skapar raden direkt. Ägaren får notisen *"<namn> följer dig"*.
- **Privat profil:** man kan inte skapa raden själv. Knappen **Be om att följa** skapar en förfrågan; den blir **Förfrågan skickad**, och ett nytt tryck drar tillbaka den (då försvinner också ägarens notis). Ägaren får notisen *"<namn> vill följa dig"*.
- **Godkänn:** förfrågan blir en rad i `follows`. Den som frågade får notisen *"<namn> godkände din förfrågan"*.
- **Neka:** förfrågan tas bort. Ingen notis. För den som frågade går knappen tillbaka till Be om att följa.
- **Ta bort följare:** raden i `follows` tas bort, tyst.
- **Publik → privat:** de som redan följer behåller sin åtkomst (raderna finns kvar).
- **Privat → publik:** väntande förfrågningar blir följningar, utan notiser.
- **Vem ser vad på en privat profil:** ägaren och de som följer ser allt som i dag på en publik profil. Andra inloggade och gäster ser **toppen** (omslag, avatar, namn, @handle, siffror, bio, kanaler) och raden *"Profilen är privat. Be om att följa för att se samlingarna."* i stället för samlingarna. Samlingar märkta Publik syns för ägaren och följarna, aldrig för andra; önskelistor och privata samlingar aldrig för någon annan än ägaren (som i dag).
- **Konto krävs** för att följa och be om att följa (som i dag för personer, brief 91). En gäst som trycker får inloggningsarket.
- Man kan inte följa eller fråga sig själv.

## Gör

### 1. Databas (ny migration, kör den inte)
- Tabellen `follow_requests (requester_id, target_id, created_at)`, primärnyckel båda id:na, cascade när ett konto raderas. RLS: läses av båda parter, inga direkta skrivningar från klienten.
- **`follows`:** en klient får bara skapa en rad med `target_type = person` om målets profil är publik. Annars går det bara via funktionerna nedan. Ägaren av en profil ska kunna ta bort rader där hen är målet (via funktion om RLS inte räcker).
- **Funktioner** (security definer, användaren ur JWT:n, riktigt konto krävs; svarar med en kort status som `ok` · `requested` · `already` · `denied` · `invalid`):
  - `follow_person(target)`: publik → följning; privat → förfrågan. Returnerar vilket.
  - `unfollow_person(target)` och `withdraw_follow_request(target)`.
  - `follow_requests_list()` (för ägaren: den som frågade, namn, handle, avatar, tid) och `follow_requests_count()`.
  - `approve_follow_request(requester)`, `decline_follow_request(requester)`.
  - `followers_list()` (för ägaren) och `remove_follower(user)`.
  - Något som ger profilsidan vad den behöver om **en** profil, även en privat: toppens fält, publik ja/nej, och om tittaren följer, har en väntande förfrågan, och får se samlingarna. Välj själv mellan en funktion och en ändrad policy på `profiles`, men andra än ägaren och följarna får aldrig se mer av en privat profil än toppen. Skriv valet och skälet i rapporten.
- **Samlingar:** policyn för användares samlingar märkta Publik ändras från "ägarens profil är publik" till "ägarens profil är publik, eller tittaren följer ägaren".
- **Byte privat → publik:** trigger som gör om väntande förfrågningar till följningar.
- **Notiser:** nya typer `follow_new` (till ägaren av en publik profil), `follow_request` (till ägaren av en privat), `follow_accepted` (till den som frågade). Notisen `follow_request` tas bort om förfrågan dras tillbaka, godkänns eller nekas. Payload med den andras id, namn, handle och avatar.
- **Följarsiffran:** riktig (antal rader i `follows`) för riktiga konton, oförändrat påhittad för de påhittade personerna.
- `db:verify`: alla regler ovan, särskilt att en annan inte kan läsa en privat profils samlingar eller följare, inte kan skapa en följning av en privat profil direkt, att neka inte lämnar spår för den som frågade, att privat → publik gör om förfrågningarna, och att en gäst inte kan följa eller fråga.

### 2. Profildetalj
- Knappen: **Följ / Följer** (publik), **Be om att följa / Förfrågan skickad** (privat, inte följd). Samma `Pill` som i dag. Följer på en privat profil fungerar som vanligt (tryck = sluta följa, med samma bekräftelse som i dag om en sådan finns; följer man en privat profil igen måste man fråga på nytt, säg det i bekräftelsen: "Du behöver be om att följa igen.").
- Privat profil man inte följer: toppen och raden enligt reglerna, ingen hylla.
- Följarsiffran riktig för riktiga konton.

### 3. Notiser (`app/notifications.tsx`)
- Visa de tre nya typerna i listan (riktiga, från databasen, tillsammans med önskelistornas). `follow_request` har knapparna **Godkänn** och **Neka** direkt på raden; efter ett tryck ersätts de av texten "Godkänd" eller tas raden bort. Tryck på raden i övrigt öppnar den andras profil.
- Klockans prick räknar riktiga olästa notiser som i dag.

### 4. Inställningar › Integritet
- Under växeln Publik profil: raderna **Följförfrågningar** (värdet antal väntande, bara när profilen är privat eller det finns väntande) och **Följare** (värdet antal).
- **Följförfrågningar:** lista med avatar, namn, @handle och knapparna Godkänn och Neka. Tomläge "Inga förfrågningar".
- **Följare:** lista med avatar, namn, @handle och **Ta bort** (bekräftelse: "Ta bort @x som följare? @x får inte veta det."). Tomläge "Inga följare än".
- **Siffra:** antalet väntande förfrågningar visas som en liten siffra (samma stil som notisprickens röda, `danger`) på raden Integritet och på raden Inställningar i panelen. Lägg till komponenten i designsystemet om den inte finns.

### 5. Docs
- `fas05-datamodell.md`: `follow_requests`, reglerna, funktionerna och notistyperna (rad i "Tillägg vid bygget"), och ändra "Följning" under Samlingar, sparat och följningar.
- `designsystem.md`: siffran på raderna och notisraden med knappar.
- `plan.md`: 144b klar.
- Ändra inte `wireframes.md` om inte koden avviker.

## Inte i den här briefen
- Blockera och rapportera (145), sök efter personer.
- Notisinställningarna (dummy) och push.

## Verifiera
- `npx tsc --noEmit`, Metro-check och `npm run db:verify` (efter att Daniel kört migrationen).
- Teststeg för Expo Go med **två riktiga konton** (två telefoner, eller logga ut och in): nå den andras profil via en delad önskelista; följ en publik profil (notis hos den andra); gör profilen privat, be om att följa, dra tillbaka, be igen; neka (ingen notis, knappen tillbaka); be igen och godkänn från notisen och från Integritet (notis hos den som frågade, samlingarna syns); ta bort följaren; byt till publik med en väntande förfrågan; siffran på Integritet och Inställningar; ljust och mörkt tema.

## Rapport och commit
- Skriv migrationen men kör den inte. Daniel kör den själv, ett kommando per rad i rapporten.
- `docs/briefs/144b-rapport.md`: vad som gjordes, **alla beslut du tog själv**, fynd, teststeg.
- Committa och pusha när tsc och Metro är gröna. Ta med den här briefen.
