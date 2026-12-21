# Brief 141: profilpanelens struktur

*Från Claude (designtråden), 2026-12-21. Beslut Daniel 2026-12-21: panelen har dubbletter av Sparat och en ologisk ordning i Inställningar. Fas 0.5, bara appen, ingen databasändring. Design i `wireframes.md` §9 och `ia-karta.md` (Profil, Inställningar), redan uppdaterade.*

**Mål:** panelen har Min profil · Inställningar · Hjälp · Logga ut och versionen längst ner. Inställningar är ordnad Profil · Utseende · Notiser · Konto, och Notiser är en egen undersida.

## Läs först
- `docs/wireframes.md` §9 (gäller, läs hela avsnittet).
- `components/profile/ProfileHome.tsx`, `SettingsPage.tsx`, `PanelPage.tsx`, `panelContext.ts`, `ProfilePanel.tsx`.
- `app/profile/[id].tsx` (Profildetalj, i dag för påhittade personer via `usePeople`).
- `components/GroupedList.tsx` och `designsystem.md` (Grupperade listor).

## Gör

### 1. Panelen (`ProfileHome`)
- Ta bort raderna **Sparade produkter** och **Mina listor**.
- Ny rad **Min profil** först (ikon: den som passar ur `ikonlista.md`, säg vilken i rapporten). Visas bara för riktiga konton. Gästen har Logga in överst som i dag.
- Raderna blir: Min profil · Inställningar · Hjälp · Logga ut.
- Längst ner i panelen: **"Version <version>"** i `caption`, `textTertiary`, centrerad, utan tryckyta, med säkert avstånd till underkanten. Samma källa som dagens rad Om (`Constants.expoConfig?.version`).
- Räknarna Följer/Sparade ligger kvar.

### 2. Min profil
- Stänger panelen och öppnar `/profile/[id]` med den egna profilen i full bredd, med samma övergång som när panelen öppnar Sparat i dag.
- Profildetaljen måste klara den egna användaren, även när profilen är **privat** och därför inte finns bland de publika personerna. Ägaren ser sina samlingar märkta Publik, som andra skulle se dem om profilen var publik. Önskelistor och privata samlingar visas inte.
- På den egna profilen ersätts **Följ** av **Redigera profil** (samma knappstil). Den öppnar profilpanelen direkt på Inställningar (via `panelContext`). Bygg det enklaste som fungerar och beskriv i rapporten hur.
- Är profilen privat visas raden **"Din profil är privat. Bara du ser det här."** under namnet (`body`, `textSecondary`).
- Följarsiffran är dummy som i dag.

### 3. Inställningar (`SettingsPage`)
Ny ordning:
1. **Profil** (bara riktiga konton): Profilbild · Visningsnamn · Användarnamn · Publik profil. Samma rader och steg som i dagens Konto, bara flyttade.
2. **Utseende:** oförändrat.
3. **Notiser:** en rad "Notiser" med chevron till den nya undersidan (punkt 4). Dummyväxlarna flyttar dit.
4. **Konto** (bara riktiga konton): **Inloggad med**, värdet "Apple" eller e-postadressen, ingen tryckyta. Läs inloggningssättet ur sessionen (identiteterna i Supabase Auth), och visa Apple om båda finns. Sedan **Radera konto** som i dag. Gästen behåller Radera mina data där den ligger i dag.
5. **Utvecklare:** oförändrat, bara i utvecklingsläge.
- Ta bort sektionen **Om**. Versionen finns nu i panelen.

### 4. Ny undersida Notiser (`components/profile/NotificationsSettingsPage.tsx`)
Glider in som övriga undersidor. Rubrik "Notiser". Tre sektioner:
- **Kanaler:** I appen, värdet "Alltid på" · Mejl, värdet "Kommer snart" · Telefonnotis, värdet "Kommer snart". Inga växlar och ingen tryckyta.
- **Notistyper** (växlar, dummy, lokalt state som i dag, sparas inte): Nytt från det du följer, med hjälptexten "Nya samlingar. Nya produkter syns i Följer." · Lägre pris på sparat · Prisbevakningar · Nya följare · Omnämningar.
- **Önskelistor:** Ändringar i det du reserverat, värdet "Alltid på", hjälptexten "När någon tar bort eller ändrar en produkt du reserverat."
- Hjälptexter under raden i `caption`, `textSecondary`. Har `GroupedRow` inget stöd för det, lägg till en valfri prop och skriv det i `designsystem.md` (Grupperade listor).

### 5. Docs
- `designsystem.md`: Grupperade listor (om något ändrats) och profilpanelens versionsrad.
- `plan.md`: brief 141 klar under Kodläge eller där profilpanelen beskrivs.
- Ändra inte `wireframes.md` §9 eller `ia-karta.md` om inte koden avviker. Avviker den, skriv varför i rapporten och uppdatera dem.

## Inte i den här briefen
- Riktiga notisinställningar, mejl och push (steg F).
- Valet Från alla / Från de du följer för Omnämningar (Fas 1+).
- Hjälpsidans innehåll.

## Verifiera
- `npx tsc --noEmit` och Metro-check.
- Gå igenom i Expo Go (skriv stegen i rapporten så att Daniel kan prova): gäst ser Logga in, ingen Min profil, ingen Profil- eller Konto-sektion. Riktigt konto ser Min profil. Min profil öppnar den egna profilen, även när den är privat, och Redigera profil öppnar panelen på Inställningar. Notiser-undersidan och tillbaka fungerar. Versionen syns längst ner. Ljust och mörkt tema.

## Rapport och commit
- Skriv `docs/briefs/141-rapport.md`: vad som gjordes, **alla beslut du tog själv** (t.ex. ikon för Min profil, hur Redigera profil öppnar panelen, hur inloggningssättet läses), fynd, teststeg.
- Committa och pusha när tsc och Metro är gröna. Ta med de redan ändrade `docs/wireframes.md`, `docs/ia-karta.md` och den här briefen i commiten.
