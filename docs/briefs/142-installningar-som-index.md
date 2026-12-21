# Brief 142: profilpanelens överdel och Inställningar som indexsida

*Från Claude (designtråden), 2026-12-21. Uppföljning av brief 141 efter Daniels test samma dag: raden Min profil ledde ut ur panelen bland rader som borrar nedåt, och Inställningar var svår att skanna när allt låg efter varandra. Fas 0.5, bara appen, ingen databasändring. Design i `wireframes.md` §9 och `ia-karta.md` (Profil, Inställningar), redan uppdaterade.*

**Mål:** överdelen av panelen öppnar den egna profilen, och Inställningar är en indexsida med en rad per område som var och en öppnar en egen sida.

## Läs först
- `docs/wireframes.md` §9 (gäller, läs hela avsnittet).
- `docs/briefs/141-rapport.md`.
- `components/profile/ProfileHome.tsx`, `SettingsPage.tsx`, `PublicProfilePage.tsx`, `NotificationsSettingsPage.tsx`, `PanelPage.tsx`, `panelContext.ts`.
- `app/profile/[id].tsx` och `lib/ownProfile.ts`.

## Gör

### 1. Panelens överdel (`ProfileHome`)
- Ta bort raden **Min profil**.
- Under namnet (och @handle/e-post), lägg länken **"Visa profil ›"** (`body`, `textSecondary`, med chevron).
- Hela överdelen (avatar, namn, @handle, e-post, Visa profil) blir **en** tryckyta som stänger panelen och öppnar `/profile/me`, samma väg som Min profil i dag. En `accessibilityLabel` som "Visa din profil".
- Avataren öppnar **inte** längre bildmenyn och namnet öppnar **inte** längre Visningsnamn. Det görs i Inställningar › Profil.
- Gäst: överdelen är inte tryckbar och har ingen Visa profil. Logga in ligger överst som i dag.
- Rader: Inställningar · Hjälp · Logga ut. Versionen och räknarna oförändrade.

### 2. Redigera profil
På den egna Profildetaljen öppnar **Redigera profil** panelen direkt på **Inställningar › Profil** (inte på indexsidan). Tillbakapilen där leder till indexsidan.

### 3. Inställningar som indexsida (`SettingsPage`)
Bara rader med chevron och ett kort värde till höger. Inga växlar, segment eller steg direkt på indexsidan. Ordning:
1. **Profil ›** (bara riktiga konton, inget värde).
2. **Integritet ›** (bara riktiga konton), värdet **Publik** eller **Privat**.
3. **Notiser ›**, inget värde.
4. **Utseende ›**, värdet **System**, **Ljust** eller **Mörkt**.
5. **Konto ›** (bara riktiga konton), inget värde.
6. **Utvecklare** (bara i utvecklingsläge), som i dag.
- **Gäst:** Utseende ›, Notiser › och raden **Radera mina data** direkt på indexsidan, som i dag.
- Inga sektionsrubriker behövs på indexsidan om raderna läses bra utan. Pröva och beskriv vad du valde.

### 4. Sidorna
- **Profil** (ny sida): Profilbild (samma meny som i dag, brief 133) · Visningsnamn · Användarnamn. Raderna och stegen finns redan, flytta dem.
- **Integritet** (ny sida eller dagens `PublicProfilePage` med rubriken Integritet): växeln Publik profil med dagens förklaring. Värdet på indexsidan följer växeln direkt.
- **Notiser:** oförändrad.
- **Utseende** (ny sida): tre rader Ljust · Mörkt · System med en bock på den valda (ikonen ur `ikonlista.md`, säg vilken). Gäller direkt, sparas som i dag.
- **Konto** (ny sida): Inloggad med · Radera konto, flyttade från dagens Konto-sektion.
- Alla sidor glider in som övriga undersidor, med tillbakapil och drag från vänsterkanten.

### 5. Docs
- `designsystem.md`: profilpanelens överdel (tryckytan och Visa profil) och, om en ny radvariant behövs, Grupperade listor.
- `plan.md`: brief 142 klar. Rör inte punkten "Profilen före release" utöver att bocka av 142-delen.
- Ändra inte `wireframes.md` §9 eller `ia-karta.md` om inte koden avviker. Avviker den, skriv varför i rapporten och uppdatera dem.

## Inte i den här briefen
- Omslagsbild, bio och sociala kanaler (brief 143) och följförfrågningar och följare (brief 144). Raderna för dem visas inte förrän de är byggda.
- Ändringar i Notiser-sidan.

## Verifiera
- `npx tsc --noEmit` och Metro-check.
- Teststeg i rapporten så att Daniel kan prova i Expo Go: gäst (ingen tryckbar överdel, indexsidan med Utseende, Notiser och Radera mina data); riktigt konto (överdelen öppnar profilen, Redigera profil öppnar Inställningar › Profil, varje rad på indexsidan öppnar rätt sida och tillbaka, värdena för Integritet och Utseende följer ändringen direkt, Radera konto når sista frågan men avbryts); ljust och mörkt tema; skärmläsare läser överdelen som en knapp.

## Rapport och commit
- Skriv `docs/briefs/142-rapport.md`: vad som gjordes, **alla beslut du tog själv**, fynd, teststeg.
- Committa och pusha när tsc och Metro är gröna. Ta med de redan ändrade `docs/wireframes.md`, `docs/ia-karta.md`, `docs/spec-forslag.md`, `docs/plan.md` och den här briefen i commiten.
