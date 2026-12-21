# Rapport brief 141: profilpanelens struktur

*2026-12-21. tsc och Metro gröna. Inte provad i simulatorn eller Expo Go: teststegen nedan är för Daniel.*

## Gjort
1. **Panelen** (`ProfileHome.tsx`): Sparade produkter och Mina listor är borttagna. Raderna är nu Min profil (bara riktiga konton) · Inställningar · Hjälp · Logga ut. Gästen har Logga in överst som förut. Längst ner står "Version <version>" (`caption`, `textTertiary`, centrerad, ingen tryckyta), ur `Constants.expoConfig?.version`. Räknarna Följer/Sparade finns kvar.
2. **Min profil** stänger panelen (`panel.leave`) och gör `router.push('/profile/me')`. Det är samma väg som Sparade produkter tog förut, så övergången är densamma.
3. **Profildetalj** (`app/profile/[id].tsx`): id `me` (`lib/ownProfile.ts`, `OWN_PROFILE_ID`) bygger personen ur den egna profilen (`useOwnProfile`). Därför syns sidan även när profilen är privat.
   - Samlingarna är de egna med typ samling och synlighet Publik. Önskelistor och privata samlingar visas inte.
   - Omslaget är första produktens bild. Antalet är antalet produkter.
   - Följ ersätts av Redigera profil (samma `Pill`).
   - Är profilen privat står "Din profil är privat. Bara du ser det här." under namnet (`body`, `textSecondary`).
   - Följarsiffran är 0, en dummy precis som för övriga personer.
4. **Inställningar** (`SettingsPage.tsx`) har ordningen Profil · Utseende · Notiser · Konto · Utvecklare.
   - Profilraderna är samma rader och steg som i förra Konto, flyttade.
   - Notiser är en rad med chevron till undersidan.
   - Konto har Inloggad med (Apple eller e-postadressen, ingen tryckyta) och sedan Radera konto.
   - Om är borttaget.
5. **Notiser** (`NotificationsSettingsPage.tsx`, ny sida `notifications` i `panelContext` och `ProfilePanel`) har tre sektioner:
   - Kanaler: värden, inga växlar.
   - Notistyper: dummyväxlar i lokalt läge.
   - Önskelistor: "Alltid på" med hjälptext.
6. **`GroupedRow`** fick den valfria propen `hint`: hjälptext under etiketten i `caption`, `textSecondary`.
7. **Docs:**
   - `designsystem.md`: `hint` under Grupperade listor och versionsraden under Profilpanelen.
   - `plan.md`: Kodläge, raden Profil/Notiser/Inställningar.
   - `wireframes.md` och `ia-karta.md` är Daniels versioner, oförändrade.

## Egna beslut
- **Ikon för Min profil:** `user` (ikonlista §1, "inställningar, profil, kamera": `settings`, `user`, `camera`). Gästens Logga in använder också `user`, men de två raderna syns aldrig samtidigt.
- **Hur Redigera profil öppnar panelen:** `openProfilePanel({ settings: true })` (`lib/profilePanel.ts`). Det är samma väg som arket Gör profilen publik använder. Panelen öppnas ovanpå Profildetaljen med Profil underst och Inställningar överst, så tillbakapilen går till Profil.
  - Jag använde inte `usePanel()`, eftersom det bara fungerar inne i panelen. Profildetaljen ligger utanför.
- **Hur inloggningssättet läses:** `lib/session.ts` har fått fältet `signInWith: 'apple' | 'email' | null`.
  - Värdet tas ur `session.user.identities[].provider`, med `app_metadata.providers` och `provider` som reserv.
  - Apple vinner om båda finns.
  - Utan Apple-identitet visas kontots e-postadress. Saknas den döljs raden.
- **Egen profils route:** `/profile/me`, inte användarens slug. En privat profil har ofta ingen slug, och uuid:t skulle krocka med hur andra personer slås upp (de har `id = slug`).
- **Gästens Radera mina data:** ligger kvar på samma plats som förut men utan rubriken Konto. Briefen säger att gästen inte har någon Konto-sektion men behåller raden. Förut hade raden rubriken Konto för gästen.
- **Versionsraden** ligger i `PanelPage`s `footer`, alltså fast vid underkanten med säkerhetsavståndet. Den skrollar inte med raderna.
- **Egen profil utan bio:** bio-raden döljs, och en tom luft (`spacing.sm`) håller avståndet till knappen. Handle döljs om det saknas.
- **Notistyperna** står alla på från början. Uppdaterade samlingar är borttagen, eftersom den inte finns i den nya listan.

## Fynd
- Zoomen på Profildetalj har inget ursprung från panelen (ingen `b`-parameter). Övergången blir då bibliotekets standard, samma som Sparade produkter hade från panelen.
- Den egna profilens samlingar kommer från de lokala egna samlingarna (`useUserCollections`). Det är samma källa som Sparat, men inte den publika katalogen. En publik samling som inte hunnit synkas syns alltså här men inte hos andra än.

## Teststeg (Expo Go)
1. **Gäst:** öppna panelen från avataren på Hem.
   - Överst ska Logga in eller skapa konto stå.
   - Ingen Min profil ska synas.
   - Raderna ska vara Inställningar · Hjälp, och "Version 1.0.0" längst ner.
2. **Gäst, Inställningar:** ordningen ska vara Utseende · Notiser · Radera mina data (utan rubrik) · Utvecklare. Det ska inte finnas någon Profil-sektion och ingen Inloggad med.
3. **Riktigt konto:** panelen ska ha Min profil · Inställningar · Hjälp · Logga ut, och versionen längst ner.
4. **Min profil:** panelen stänger och den egna profilen öppnas i full bredd med Redigera profil.
   - Med Publik profil Av ska raden "Din profil är privat. Bara du ser det här." stå under namnet.
   - Gör en egen samling Publik: den ska synas under Samlingar. Önskelistor och privata samlingar ska inte synas.
5. **Redigera profil:** panelen öppnas direkt på Inställningar, och tillbakapilen går till Profil.
6. **Inställningar (riktigt konto):** ordningen ska vara Profil · Utseende · Notiser · Konto.
   - Konto ska visa Inloggad med "Apple" eller e-postadressen och sedan Radera konto.
   - Om ska inte finnas.
7. **Notiser:**
   - Raden glider in undersidan.
   - Kanalerna ska visa värden utan växlar.
   - Växlarna ska gå att slå om.
   - Hjälptexterna ska stå under Nytt från det du följer och Ändringar i det du reserverat.
   - Både tillbakapilen och drag från vänsterkanten ska gå tillbaka.
8. Gör om stegen i ljust och mörkt tema.
