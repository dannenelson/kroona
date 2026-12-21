# Rapport brief 142: profilpanelens överdel och Inställningar som indexsida

*2026-12-21. tsc och Metro gröna. Inte provad i simulatorn eller Expo Go: teststegen nedan är för Daniel.*

## Gjort
1. **Panelens överdel** (`ProfileHome.tsx`):
   - Raden Min profil är borttagen.
   - Under namnet, @handle och e-post står "Visa profil ›" (`body`, `textSecondary`, chevron).
   - För ett riktigt konto är hela överdelen en `Pressable`. Den läses som en knapp med etiketten "Visa din profil", är markerad (`pressed`) medan den trycks, stänger panelen (`panel.leave`) och öppnar `/profile/me`.
   - Avataren öppnar inte längre bildmenyn och namnet öppnar inte längre Visningsnamn.
   - Gäst: ingen tryckyta och ingen Visa profil. Logga in ligger överst som förut.
   - Raderna är Inställningar · Hjälp · Logga ut.
2. **Redigera profil** på den egna Profildetaljen öppnar panelen direkt på Inställningar › Profil. Tillbakapilen går till indexsidan och sedan till panelens första sida.
   - Det görs med `openProfilePanel({ pages: PROFILE_SETTINGS_PATH })`, där `PROFILE_SETTINGS_PATH = ['settings', 'profileSettings']` (`lib/profilePanel.ts`).
   - `settings: boolean` i panelens begäran är ersatt av `pages: PanelPageName[]`: sidorna läggs ovanpå Profil utan animation när panelen öppnas.
3. **Inställningar** (`SettingsPage.tsx`) är en indexsida med Profil › · Integritet › (Publik/Privat) · Notiser › · Utseende › (Ljust/Mörkt/System) · Konto › · Utvecklare (dev).
   - Profil, Integritet och Konto syns bara för riktiga konton.
   - Gästen ser Notiser ›, Utseende › och Radera mina data direkt på sidan.
4. **Sidorna:**
   - **Profil** (ny `ProfileSettingsPage.tsx`): Profilbild · Visningsnamn · Användarnamn, med samma meny och steg som förut.
   - **Integritet**: dagens `PublicProfilePage` med rubriken Integritet. Raden heter fortfarande Publik profil och har samma förklaring. Värdet på indexsidan kommer ur profilens cache, så det följer växeln direkt.
   - **Utseende** (ny `AppearancePage.tsx`): Ljust · Mörkt · System med bock på den valda. Det gäller direkt och sparas som förut.
   - **Konto** (ny `AccountPage.tsx`): Inloggad med · Radera konto.
   - **Notiser**: oförändrad.
5. **`GroupedRow`** fick propen `selected`: en valrad med bock, utan chevron, som läses som en radioknapp.
6. **Docs:**
   - `designsystem.md`: Grupperade listor (valrad och indexsidor), och Profilpanelen (överdelen, `pages`).
   - `plan.md`: 142-delen av "Profilen före release" är avbockad, och raden i Kodläge är uppdaterad.
   - `wireframes.md`, `ia-karta.md` och `spec-forslag.md` är Daniels versioner, oförändrade.

## Egna beslut
- **Inga sektionsrubriker på indexsidan.** Raderna är själva rubrikerna. Gästens Radera mina data står i en egen grupp med luft ovanför, så att den inte ser ut som ett område. Utvecklare behåller sin rubrik, eftersom den bara syns i utvecklingsläge.
- **Bockens ikon:** `check` (ikonlista §1), storlek 20 som radikonerna. Platsen för bocken finns även när raden inte är vald, så att raderna inte hoppar.
- **Valrad som radioknapp:** `accessibilityRole="radio"` och `checked`, så att skärmläsaren säger vilket val som gäller.
- **Rader med värde** läses som "etikett, värde", t.ex. "Integritet, Privat".
- **Gästens överdel** har `accessible={false}`, så att namnet läses som rubrik precis som förut.
- **Medan profilen hämtas** är överdelen inte tryckbar. Den blir det när profilen finns.
- **Ändra i Inställningar** i arket Gör profilen publik öppnar nu också Inställningar › Profil (förut indexsidan). Där ändras namnet och användarnamnet som arket visar.
- **Gästens ordning** är Notiser › · Utseende ›, samma ordning som för riktiga konton. Briefen räknar upp dem i omvänd ordning.
- **Integritet** är dagens sida med ny rubrik, inte en ny fil. `PUBLIC_PROFILE_TEXT` fick `page`, `public` och `private`.

## Fynd
- `SegmentedIcons` används inte längre i Inställningar, men finns kvar i andra delar av appen.
- När panelen öppnas på Inställningar › Profil ritas alla tre sidorna på en gång. Det syns inte, men tillbakadraget från vänsterkanten fungerar genom alla.

## Teststeg (Expo Go)
1. **Gäst:**
   - Öppna panelen. Överdelen ska inte reagera på tryck och "Visa profil" ska inte finnas. Logga in ska stå överst.
   - Gå till Inställningar. Där ska stå Notiser › och Utseende ›, sedan Radera mina data och Utvecklare.
   - Det ska inte finnas någon Profil, Integritet eller Konto.
2. **Riktigt konto, överdelen:** tryck någonstans i överdelen (även på avataren). Ytan ska markeras, panelen stänga och den egna profilen öppnas.
3. **Redigera profil:** panelen ska öppnas på Inställningar › Profil. Tillbaka ska gå till indexsidan och sedan till panelens första sida.
4. **Indexsidan:** varje rad ska öppna rätt sida, och både tillbakapilen och drag från vänsterkanten ska gå tillbaka.
5. **Integritet:** slå om Publik profil och gå tillbaka. Värdet ska vara Publik eller Privat enligt växeln.
6. **Utseende:** välj Mörkt. Temat ska ändras direkt, bocken flytta och värdet på indexsidan bli Mörkt. Gör samma sak med Ljust och System.
7. **Konto:** Inloggad med ska visa Apple eller e-postadressen. Gå till Radera konto, fram till den sista frågan, och tryck Avbryt.
8. **Arket Gör profilen publik:** "Ändra i Inställningar" ska öppna Inställningar › Profil.
9. Gör om stegen i ljust och mörkt tema.
10. Med VoiceOver ska överdelen läsas som en knapp, "Visa din profil", och Utseendes rader som radioknappar.
