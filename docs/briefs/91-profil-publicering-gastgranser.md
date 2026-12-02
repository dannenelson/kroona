# Brief 91 — Vad en gäst kan göra, publik/privat profil och handle

**Mål:** Egna listor och att följa personer kräver ett riktigt konto. Profilen kan vara publik eller privat, och handle hanteras i Inställningar med en kontroll medan man skriver. Apple-knappen följer designsystemet, och notispricken blir röd.

**Fas:** 0.5, steg C (uppföljning av 88–90). Besluten står i `docs/fas05-datamodell.md`, Del 2 beslut 3 (ändrat 2026-12-02), och i `docs/spec-forslag.md` H3 (privat och publik profil).

---

## Läs först

- `docs/fas05-datamodell.md`: Del 2 (särskilt beslut 3) och rapporterna `docs/briefs/88–90`
- `docs/spec-forslag.md` H3
- `lib/auth.ts`, `lib/session.ts`, `lib/db/userData.ts`, `lib/db/profile.ts`, `supabase/migrations/` (RLS och handle)
- `app/me.tsx`, `app/settings.tsx`, inloggningsarket och handle-arket från 89, Skapa och Redigera samling, "Spara i …", Följ-knappen på Profildetalj
- `docs/design.md` (§ om `danger`) och `docs/designsystem.md`: knappar, rader, växlar, fält
- Apples riktlinjer för Sign in with Apple-knappar (Human Interface Guidelines). Läs den aktuella versionen.
- Skills: `supabase:supabase`, `supabase:supabase-postgres-best-practices`, `hig-compliance-auditor:hig-compliance-auditor`, `design-skills:ux-writing`

## Inventera först (Plan Mode)

Rapportera innan du ändrar något:
1. Alla ställen där en gäst i dag kan skapa en samling eller önskelista, och följa en person.
2. Vad Apples riktlinjer kräver av en egen Sign in with Apple-knapp, och hur den kan byggas med designsystemets knapp.
3. Förslag på värden för `danger` i ljust och mörkt tema (se `design.md`, där den är planerad men saknar värden), med kontrast mot bakgrunden enligt WCAG.
4. Förslag på flöde, filer, migrationer och texter (lista). Vänta på godkännande innan du bygger.

---

## Gör

### 1. Vad en gäst kan göra
- **Kräver konto:** skapa samling eller önskelista, och följa en person. Försöker en gäst öppnas inloggningsarket med en rad som förklarar varför. Efter inloggningen fullföljs det man försökte göra, som Publik i 89.
- **Fritt för gäst:** spara produkter (bokmärket), följa varumärken, butiker, samlingar och områden, bläddra, söka, dialogen och klicka vidare.
- **RLS:** en gäst kan inte skapa rader i `collections` och inte följa `person` (samma `is_anonymous`-kontroll som för Publik). Listor som en gäst redan har ligger kvar och kan redigeras och tas bort, men inga nya skapas.
- **"Spara i …":** för en gäst visas bara Sparade produkter. Raden "Ny samling" öppnar inloggningsarket.
- **Den mjuka frågan i Sparat** (`loginPromptDismissed`) tas bort, både komponenten och nyckeln.

### 2. Publik och privat profil
- **Inställningar → Konto** (bara riktiga konton): en växel "Publik profil" och raden "Användarnamn" som öppnar ett fält för handle.
- **Privat profil:** samlingar som är märkta Publik visas inte för andra, men deras inställning ligger kvar. Gör det i RLS för `collections` (ägarens profil måste vara publik för att andra ska se den) och ta bort det dubbla filtret i `fetchCollections` om RLS räcker.
- **Göra en samling publik med privat profil:** ett ark med texten att profilen blir publik så att samlingen kan visas, och hur man syns (namn och @handle). **Handle går inte att ändra där.** Arket har en länk till Inställningar → Konto. Bekräftar man blir profilen publik och samlingen sparas. Ersätter handle-arket från 89.
- **Handle i Inställningar:** kontroll medan man skriver (efter en kort paus) via en databasfunktion som svarar ledig eller upptagen, plus regeln för tecken och längd. Den unika regeln i databasen är sista spärren. Lugna texter för upptaget, fel tecken och för kort eller för långt.
- **Handle fylls inte om automatiskt** efter att användaren själv har ändrat det.

### 3. Apple-knappen
Byggs med designsystemets knapp i stället för Apples färdiga komponent, inom Apples riktlinjer (Apples logotyp, texten "Fortsätt med Apple", minst lika framträdande som e-postvalet). Inloggningen fungerar som i 89.

### 4. Notispricken
- Committa Daniels ändrade `assets/svg/icons/notification-filled.svg` (större prick).
- Lägg till token `danger` (ljust och mörkt) enligt det godkända förslaget, och använd den för pricken när ikonen visar olästa notiser. Använd den också för de destruktiva valen från 90 om de i dag har en hårdkodad färg.
- `docs/design.md`: fyll i värdena för `danger`.

### 5. Profil visar "Gäst" en stund
När ett riktigt konto startar appen visas "Gäst" tills profilen hämtats (fynd från 90). Visa en lugn platshållare i stället, eller använd namnet från sessionen tills profilen finns.

### 6. Dokument och rapport
- `docs/fas05-datamodell.md`: lägg till det som avviker från modellen i "Tillägg vid bygget". Beslut 3 i Del 2 är redan ändrat (committa ändringen med första commiten, liksom raden i `docs/idebank.md`).
- `docs/plan.md`: en rad under steg C om brief 91.
- **Spara rapporten som `docs/briefs/91-rapport.md`** och committa den. Skriv i chatten bara en kort sammanfattning och sökvägen.

---

## Gör INTE

- Bygga följarförfrågningar, godkännande eller listan över följare (Fas 1+, spec-forslag H3).
- Bygga sök efter personer.
- Kräva konto för bokmärket eller för att följa varumärken, butiker, samlingar och områden.
- Ändra hälsningsfraserna (idébanken).
- Ändra inloggningsflödet i 89 utöver knappens utseende.

## Klart när

- [ ] `tsc --noEmit` utan fel, Metro utan nya varningar, `npm run db:verify` bara ✅ (med kontroller för de nya reglerna och funktionen för handle).
- [ ] En gäst kan inte skapa en lista eller följa en person, varken via API:t eller i appen. Arket öppnas, och efter inloggningen fullföljs handlingen.
- [ ] En gäst kan spara produkter och följa varumärken som förut.
- [ ] En privat profils publika samlingar syns inte för ett annat konto, men syns igen när profilen blir publik.
- [ ] Ett upptaget handle visas som upptaget medan man skriver.
- [ ] Apple-knappen följer designsystemet och fungerar (Daniel testar på telefonen).
- [ ] Notispricken är röd i båda temana.
- [ ] Committat och pushat, en commit per del som klarat `tsc`.

## Rapportera (i `docs/briefs/91-rapport.md`)

1. Vad som byggdes, del för del.
2. **Dina egna beslut** i en lista (texter, värdena för `danger`, Apple-knappens utformning, platshållaren i Profil).
3. **Testlista för Daniel på telefonen.**
4. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
