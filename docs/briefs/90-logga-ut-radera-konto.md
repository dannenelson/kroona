# Brief 90 — Logga ut och radera konto

**Mål:** Ett riktigt konto kan logga ut, och alla kan radera sitt konto med all sin data. Hem visar rätt avatar.

**Fas:** 0.5, steg C (del 3 av 3). Bygger på 88–89. Besluten står i `docs/fas05-datamodell.md`, "Del 2 — Inloggning" (beslut 7 och 8). **Ändring mot beslut 7:** återkallelsen av Apple-token (och att spara Apples `authorizationCode`) flyttas till steg F (telefonbygge), eftersom den kräver Apple Developer-kontot och behövs först vid granskning i App Store.

---

## Läs först

- `docs/fas05-datamodell.md`: Del 2, och rapporterna från 88 och 89
- `lib/session.ts`, `lib/auth.ts`, `lib/db/userData.ts`, `context/ArchiveContext.tsx`
- `app/me.tsx` (Profil), `app/settings.tsx`, `components/Header.tsx`
- `docs/design.md`, `docs/designsystem.md` (rader, bekräftelser, destruktiva val)
- Skills: `supabase:supabase`, `design-skills:ux-writing`

## Inventera först (Plan Mode)

Rapportera innan du ändrar något:
1. Var Logga ut och Radera konto passar i Profil och Inställningar, med dagens rader och sektioner.
2. Vilka lokala nycklar som ska rensas vid utloggning och radering (arkivet, `loginPromptDismissed`, senast öppnade samling, flaggan från importen och liknande), och vilka som ligger kvar (temat).
3. Om det finns en befintlig komponent för bekräftelse av ett destruktivt val, eller om en ska byggas.
4. Förslag på flöde, filer och texter (lista). Vänta på godkännande innan du bygger.

---

## Gör

### 1. Logga ut
- **Var:** direkt i Profil, som en rad längst ned. Visas bara för riktiga konton. En gäst ser den inte.
- **Bekräftelse:** en kort bekräftelse som säger att dialoger och sökningar på enheten tas bort.
- **Efter:** `signOut`, en ny anonym session, användarcachen tömd och de lokala nycklarna från inventeringen rensade (temat ligger kvar). Appen ser ut som för en ny gäst, med förvalt följda. Snackbar "Du är utloggad".

### 2. Radera konto
- **Var:** Inställningar, en sektion "Konto" längst ned. För riktiga konton heter raden "Radera konto", för gäster "Radera mina data".
- **Bekräftelse:** säger tydligt vad som tas bort (sparat, listor, önskelistor, följningar, profil) och att det inte går att ångra. Ett tydligt destruktivt val och ett Avbryt. Inget extra steg som att skriva in text.
- **Edge Function `delete-account`:** läser användaren ur JWT:n (tar aldrig emot ett id) och tar bort användaren med `auth.admin.deleteUser`. Det sparade, listorna, följningarna och profilen följer med via `ON DELETE CASCADE`. Kontrollera att alla tabeller med användardata faktiskt har cascade (också `private.ai_usage`).
- **Efter:** samma som efter utloggning: ny anonym session, tom cache, rensade lokala nycklar och snackbar "Ditt konto är raderat" (för gäst: "Din data är raderad").
- `npm run db:verify`: kontroll av att `delete-account` tar bort användaren och alla rader, och att ett anrop utan giltig JWT avvisas.

### 3. Hem visar rätt avatar
`components/Header.tsx` visar i dag dummyanvändaren ("DN") för alla. Använd samma källa som Profil: personikonen för en gäst, initialen för ett riktigt konto.

### 4. Samma e-post via Apple och e-post
Lägg till i testlistan för Daniel: logga in med Apple (riktig e-post delad), logga ut och logga in med e-post med samma adress. Det ska bli samma konto. Med dold adress hos Apple blir det ett eget konto, och det är rätt.

### 5. Dokument och rapport
- `docs/fas05-datamodell.md`, Del 2 beslut 7: lägg till att återkallelsen av Apple-token görs i steg F. Statusraden: "Steg C byggt (88–90)".
- `docs/plan.md`: steg C klart med datum. Steg F, kolumnen "Daniel gör": lägg till ".p8-nyckel för Sign in with Apple". Lägg till i steg F: "Återkalla Apple-token vid radering (spara `authorizationCode` vid inloggning), krav i App Store 5.1.1(v)".
- `docs/spec-forslag.md` har ett nytt avsnitt H3 (privat och publik profil) som inte är committat. Committa det med första commiten.
- **Spara rapporten som `docs/briefs/90-rapport.md`** och committa den. Skriv i chatten bara en kort sammanfattning och sökvägen.

---

## Gör INTE

- Återkalla Apple-token eller spara `authorizationCode` (steg F).
- Bygga publik/privat profil, handle i Inställningar eller ändra Apple-knappen (brief 91).
- Ändra inloggningsflödena från 89.
- Mjuk radering eller att avaktivera konton. Radering är på riktigt.
- Röra `assets/svg/icons/notification-filled.svg`, som är ändrad i arbetsträdet av någon annan.

## Klart när

- [ ] `tsc --noEmit` utan fel, Metro utan nya varningar, `npm run db:verify` bara ✅.
- [ ] Ett riktigt testkonto (testdomänen) loggar ut: ny anonym session, tom användardata, arkivet rensat, temat kvar.
- [ ] Ett riktigt testkonto raderas: inga rader kvar i någon tabell, inte heller i `auth.users`.
- [ ] Ett gästkonto raderas på samma sätt.
- [ ] Logga ut syns inte för en gäst.
- [ ] Hem visar personikonen för en gäst och initialen för ett riktigt konto (skärmdump av gäst i simulatorn).
- [ ] Committat och pushat, en commit per del som klarat `tsc`.

## Rapportera (i `docs/briefs/90-rapport.md`)

1. Vad som byggdes, del för del.
2. **Dina egna beslut** i en lista (placering, texter, vilka nycklar som rensas).
3. **Testlista för Daniel på telefonen:** logga ut, logga in igen och se att allt är tillbaka. Radera ett testkonto. Apple och e-post med samma adress.
4. Fynd utanför uppgiften. Nämn dem, åtgärda inte.
