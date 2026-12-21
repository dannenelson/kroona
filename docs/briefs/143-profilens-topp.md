# Brief 143: omslagsbild, bio och sociala kanaler på profilen

*Från Claude (designtråden), 2026-12-21. Beslut Daniel 2026-12-21 (`spec-forslag.md` H4). Fas 0.5, före release. Design i `wireframes.md` §4 (Toppen före release) och §9 (Inställningar › Profil), redan uppdaterade. Bygger på brief 133 (profilbild), 134 (visningsnamn) och 142 (Inställningar som indexsida).*

**Mål:** en användare kan lägga till omslagsbild, bio och sociala kanaler i Inställningar › Profil, och Profildetaljen visar dem enligt §4, både den egna och andras.

## Läs först
- `docs/wireframes.md` §4 och §9.
- `supabase/migrations/20261201135508_social.sql` (`profiles.bio` finns redan), `20261215200000_avatars.sql` (bucket och policyer för profilbilden) och `20261215210000_display_name.sql` (trigger som validerar namnet via API:t).
- `components/ProfileHero.tsx` (Partnerdetalj och Samlingsdetalj), `app/profile/[id].tsx`, `lib/db/profile.ts`, `components/auth/useAvatarMenu.ts`, `components/profile/NamePage.tsx` och sidan Profil från brief 142.
- `supabase/functions/delete-account` (tar bort profilbilderna).

## Gör

### 1. Databas (ny migration, kör den inte)
- **Omslagsbild:** kolumnen `profiles.cover_url` (text, valfri). Lagras i samma publika bucket `avatars` under `<user_id>/cover-<tidsstämpel>.jpg`, så att dagens policyer (eget konto skriver i sin mapp, gäster inte alls, listning bara i egen mapp) gäller utan nya regler. Kontrollera att policyerna inte begränsar filnamnet, och skriv i rapporten om något behövde ändras. Bara JPEG, högst 1 MB, som profilbilden.
- **Bio:** validera vid ändring via API:t, som namnet: trim, högst 160 tecken, högst 3 radbrytningar, tom blir null. Lägg det i en trigger (inte en check på kolumnen, eftersom de påhittade personerna redan har bios).
- **Sociala kanaler:** kolumnen `profiles.social` (jsonb, standard `'{}'`) med nycklarna `instagram`, `tiktok`, `pinterest`, `youtube`, värdet bara användarnamnet utan @ och utan adress. Validera i samma trigger: okända nycklar avvisas, värdet trimmas, ett inledande @ tas bort, och det ska matcha tjänstens tillåtna tecken (ta reda på reglerna per tjänst och skriv dem i rapporten; hellre lite strängt). Tomt värde tar bort nyckeln.
- Ändringar kräver riktigt konto (`is_anonymous` falskt), som övriga profilfält.
- Det som andra användare kan läsa om en profil (RLS och de funktioner som ger personer till appen) ska ta med `cover_url`, `bio` och `social`, med samma regler för publik och privat profil som i dag. Inget nytt syns för en privat profil.
- `delete-account` tar bort även omslagsbilden (den ligger i samma mapp, kontrollera att det redan sker).
- Utöka `db:verify` med fall för: för lång bio, för många radbrytningar, okänd tjänst, ogiltigt användarnamn, @ som tas bort, gäst som försöker skriva, och att en annan användare inte kan skriva i någons profil.

### 2. Inställningar › Profil
Ordning: Profilbild · Omslagsbild · Visningsnamn · Användarnamn · Bio · Sociala kanaler.
- **Omslagsbild:** värdet är en liten miniatyr i coverns format eller "Ingen". Trycket öppnar samma meny som profilbilden (Ta foto · Välj från bilder · Ta bort bild, den sista bara när det finns en bild). Beskär till coverns format (60 % av 4:5, alltså höjden 0,75 × bredden, 4:3; ta förhållandet från `ProfileHero` så att de inte kan glida isär) och skala ned till högst 1 600 px bred innan uppladdning. Den gamla filen tas bort när en ny sparas.
- **Bio:** steg som Visningsnamn, med ett flerradigt fält, räknare "N/160" och hjälptexten "Kort om dig och det du sparar." Spara stänger steget.
- **Sociala kanaler:** värdet är antalet ifyllda ("2 kanaler") eller "Inga". Steget har ett fält per tjänst med tjänstens ikon, etiketten (Instagram, TikTok, Pinterest, YouTube) och prefixet "@". Fel visas under fältet med samma mönster som Användarnamn. Spara sparar alla på en gång.
- Ikonerna för tjänsterna: lägg till dem i ikonsystemet enligt `ikonlista.md` och skriv vilka du använde.

### 3. Profildetalj (`app/profile/[id].tsx`)
Enligt `wireframes.md` §4:
- **Med omslagsbild:** `ProfileHero` som på Partnerdetalj, med samma höjd, parallax och toning. Avataren (96) överlappar coverns nederkant till vänster med en ring i bakgrundsfärgen. Följ/Följer, eller Redigera profil på den egna profilen, till höger i höjd med avataren. Zoomövergången till avataren ska fungera som i dag.
- **Utan omslagsbild:** dagens topp, oförändrad.
- Under: namn, @handle, "N följare · M samlingar", bion (radbrytningar visas, inga länkar), sedan raden med sociala kanaler: ikon och @användarnamn per ifylld kanal i ordningen Instagram · TikTok · Pinterest · YouTube, radbrytning om de inte ryms. Ett tryck öppnar tjänstens app via dess adress (`https://www.instagram.com/<namn>` osv.) med `Linking.openURL`. Bygg adressen bara ur det validerade användarnamnet och URL-koda det.
- Varje kanal har `accessibilityRole="link"` och etiketten "<Tjänst>, @<namn>".
- Den egna profilen (`/profile/me`) visar samma sak.
- Ge en eller två av de påhittade personerna omslagsbild och sociala kanaler i seed-datan, så att det går att se utan att logga in. Använd bilder som redan får användas i projektet (inga nya källor utan att fråga).

### 4. Docs
- `fas05-datamodell.md`: Användare-tabellen (`cover_url`, `social`, regler för bio) och en rad i "Tillägg vid bygget".
- `designsystem.md`: Profildetaljens topp med och utan omslagsbild, raden med sociala kanaler och stegen Bio och Sociala kanaler.
- `plan.md`: brief 143 klar under punkten "Profilen före release".
- Ändra inte `wireframes.md` om inte koden avviker. Avviker den, skriv varför i rapporten och uppdatera.

## Inte i den här briefen
- Följförfrågningar och följare (brief 144).
- Rapportera och blockera (brief 145). Lägg inget i ⋯ för det än.
- Moderering av bilder och bios.

## Verifiera
- `npx tsc --noEmit`, Metro-check och `npm run db:verify` (efter att Daniel kört migrationen).
- Teststeg i rapporten för Expo Go: lägg till, byt och ta bort omslagsbild; bio med för många tecken och rader; sociala kanaler med @, ogiltiga tecken och tomt fält; egen profil med och utan omslagsbild; en påhittad person med omslagsbild och kanaler; tryck på en kanal öppnar rätt app eller sida; privat profil visar inget nytt för andra; ljust och mörkt tema; skärmläsare.

## Rapport och commit
- Skriv migrationen men kör den inte. Daniel kör den själv, ett kommando per rad i rapporten.
- Skriv `docs/briefs/143-rapport.md`: vad som gjordes, **alla beslut du tog själv** (t.ex. teckenregler per tjänst, ikoner, beskärning, hur seed-personerna fick bilder), fynd, teststeg.
- Committa och pusha när tsc och Metro är gröna. Ta med de redan ändrade `docs/wireframes.md`, `docs/spec-forslag.md`, `docs/plan.md` och den här briefen i commiten.
