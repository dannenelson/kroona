# Brief 106 — Portalen: Köp och provision (steg E4)

**Mål:** Daniel ser klick, köp, provision per status, avvisade rapporter och Awin-hämtningarna i portalen (Kroona-admin), och kan markera köp som betalda, utan Supabase Studio.

**Fas:** 0.5, steg E4. Flyttar Kroona-admin › Köp och provision (`foretagsportal-ia.md`) ur Fas 1, plus en enkel vy över Awin-hämtningarna. Butikens egen vy (Försäljning › Klick och köp), Översikt, Statistik, export och fakturering byggs inte. Beslut Daniel 2026-12-04.

---

## Bakgrund

- **E1–E3 är klara** (briefer 103–105). Databasen har `clicks`, `conversions` med historik och returer, `conversion_rejections`, `organization_agreements`, `network_transactions` och `network_sync_runs`.
- **Adminfunktioner som finns:** `admin_conversions(limit)`, `admin_conversion(id)`, `admin_conversions_confirm_due()`, `admin_conversion_end_return_period(id)`, `admin_conversions_mark_paid(ids)`, `admin_network_sync_runs(limit)` och `admin_network_sync_now()`. Det saknas läsfunktioner för avvisade rapporter, klick, `network_transactions` och en sammanställning (fynd i rapport 104 och 105).
- **Portalen** (`portal/`, brief 102) har ramen, inloggningen, tabellerna och mönstren som ska återanvändas: Källor och inläsningar (lista + En inläsning) och Kategorimappning (`?vy=`).
- **Inga wireframes finns för den här skärmen.** Följ mönstren från Källor och inläsningar och En inläsning, och `design.md` §12. Daniel granskar resultatet visuellt och tar ändringar i designtråden.
- **Statusfärger:** spec §5 har färger per status (gul, grön, röd, blå), men portalen är monokrom (§12, ingen märkesfärg). Visa status som text (Pending, Confirmed, Cancelled, Paid) med samma neutrala märke som portalens andra statusar. Färg avgörs i designtråden.
- **Köp utan Kroona-klick** (beslut 2026-12-04): köp via nätverk utan matchat klick visas, märkta "utan Kroona-klick", och räknas inte i konverteringen per klick.

## Läs först

- `docs/foretagsportal-ia.md` (Kroona-admin › Köp och provision, Nätverk; Utan portal i 0.5)
- `docs/design.md` §12
- `docs/fas05-datamodell.md` 1c (beslut 2026-12-04, punkt 1–9)
- `docs/briefs/102-rapport.md`, `104-rapport.md`, `105-rapport.md`
- `portal/src/` (Layout, ui, api, format, pages/Sources och pages/Run)
- Migrationerna `…_clicks.sql`, `…_conversions.sql`, `…_conversion_period_history.sql`, `…_network_transactions.sql`
- Skills: `supabase:supabase`, `supabase:supabase-postgres-best-practices`

## Inventera först (Plan Mode)

1. Vilka läsfunktioner som behövs och vad de returnerar. Förslag i Gör 1. Samma mönster som portalens övriga (`security definer`, admin-kontroll först, bara säkra kolumner, aldrig nyckelns hash).
2. Hur sammanställningen räknas: period (7, 30, 90 dagar), per organisation och kanal, belopp per valuta (i praktiken SEK).
3. Hur "Hämta nu" visar resultatet när `admin_network_sync_now()` bara returnerar pg_net:s request-id (förslag: ladda om körningarna några gånger tills en ny körning syns, högst cirka 30 s).
4. Vilka komponenter i `portal/src/ui.tsx` som räcker, och vad som behöver läggas till (kryssrutor i tabell, flikrad om den inte finns).

---

## Gör

### 1. Databasen (en migration)
- `admin_conversion_summary(p_days, p_organization, p_channel)`:
  - antal klick
  - köp med Kroona-klick
  - köp utan Kroona-klick
  - konvertering per klick (köp med klick / klick)
  - ordervärde (exkl. moms)
  - provision per status (antal och belopp)
- `admin_conversions(...)` utökas (eller en ny funktion) med filter på period, organisation, kanal, status och `match_status`, och med sidvisning. Behåll den gamla signaturen om något använder den.
- `admin_rejections(p_limit, p_organization)`: tid, organisation, endpoint, orsak, kroppen (utan nyckel, max cirka 2 kB).
- `admin_clicks(p_days, p_organization, p_limit)`: tid, säljare, produkt (namn och slug), kanal, var i appen, inloggad eller gäst (inte user_id i listan), och om klicket ledde till köp.
- `admin_network_transactions(p_limit, p_problems_only)`: transaktions-id, annonsör, status hos Awin, utbetald, belopp, provision, clickref, köpet (om något), och problem (`format_error`, okänd annonsör, `paid_conflict`, ogiltigt belopp).
- `admin_organizations_with_agreement()` eller motsvarande för filtret: organisationer som har avtal eller nätverkskälla.
- Allt kräver Kroona-admin (eller service role eller en direkt anslutning), annars `42501`. Anon och `authenticated` utan adminflagga får inget.

### 2. Portalen: menyraden Köp och provision
- Ny menyrad **Köp och provision** (ikon `trending-up`) under Kategorimappning. Väg `/kop`.
- **Överst:** filter för period (7, 30 eller 90 dagar, 30 förvalt), organisation (alla eller en) och kanal (alla, direkt eller nätverk). Filtren ligger i adressen.
- **Sammanställning** som räknarkort (samma kort som En inläsning):
  - Klick, Köp, Köp utan Kroona-klick, Konvertering och Ordervärde exkl. moms
  - Provision för Pending, Confirmed, Cancelled och Paid, med antal under beloppet
- **Varning överst** om den senaste Awin-körningen har fel, med felet i klartext (t.ex. "Awin-token ogiltig eller utgången") och en länk till fliken Awin.
- **Flikar** (`?vy=`): Köp · Avvisade · Klick · Awin.

**Köp**
- **Tabell:** datum, butik, order, kanal, klick ("Kroona-klick" eller "utan Kroona-klick"), värde exkl. moms, provision och status. Filter på status.
- **Kryssrutor** på köp som är Confirmed och direkt. Knappen **Markera som betald** frågar i raden (inte i en webbläsardialog), anropar `admin_conversions_mark_paid` och visar antalet.
- **Knappen Kör förfallna nu** (`admin_conversions_confirm_due`) med en kort förklaring: "Görs annars automatiskt varje timme."
- Raden öppnar **Ett köp**.

**Ett köp** (`/kop/:id`)
- Brödsmula, order-id som rubrik och status.
- **Belopp:** värde exkl. moms, frakt (direkt), returnerat, provisionssats (direkt), provision och returperiodens slut (direkt).
- **Klicket:** tid, var i appen, produkt, inloggad eller gäst, och mål-adressen. Saknas klicket: "Utan Kroona-klick" och orsaken (`match_status` i klartext).
- **Historik:** från, till, orsak, vem och tid.
- **Returer** (direkt).
- **Awin** (nätverk): status hos Awin, utbetald, transaktionsdatum, valideringsdatum och den råa transaktionen bakom en "Visa"-knapp.
- **Åtgärder:**
  - **Markera som betald** när köpet är Confirmed och direkt.
  - **Avsluta returperioden nu** bara för köp hos en testorganisation (`organization_agreements.is_test`) och bara när köpet är Pending, med texten "Bara för test".

**Avvisade**
- Tid, organisation, endpoint, orsak i klartext och kroppen bakom "Visa".
- Orsakerna i klartext, t.ex. `click_expired` → "Klicket är äldre än 30 dagar", `duplicate_order` → "Ordern är redan rapporterad". Hela listan står i rapport 104.

**Klick**
- Tid, butik, produkt, kanal, var i appen, inloggad eller gäst, och köp (ja/nej).
- Högst 200 rader, nyaste först.

**Awin**
- Körningar: start, längd, hämtade, nya, ändrade, oförändrade, okänd annonsör, fel och felet.
- Knappen **Hämta nu** startar en körning och visar den när den är klar.
- Under körningarna: transaktioner med problem (format, okänd annonsör, `paid_conflict`, ogiltigt belopp), med den råa transaktionen bakom "Visa".
- Tomt läge: "Inga transaktioner från Awin än."

**Gemensamt**
- Belopp i kr med två decimaler och mellanrum (`format.ts`).
- Tider i svensk tid.
- Tomma lägen med en kort mening.
- Laddning och fel som på portalens andra sidor.
- Ljust och mörkt läge.

### 3. Kontroller: utöka `npm run portal:verify`
- Anon och en vanlig användare får `42501` på alla nya funktioner.
- Ingen funktion returnerar nyckelns hash eller `key_prefix`.
- Sammanställningen stämmer med en uppsättning påhittade köp, klick och avvisningar, och skriptet tar bort dem efteråt.
- Filtren (period, organisation, kanal, status) ger rätt antal.

---

## Gör INTE

- Butikens egen vy (Försäljning › Klick och köp), Översikt, Statistik, Organisationer och avtalsredigering.
- Export, fakturering och e-postlarm.
- Ändringar i appen, testbutiken eller `awin-sync`.
- Färgkodade statusar (designtråden).
- Att visa user_id eller annan personinformation i listor. I Ett köp räcker "inloggad" eller "gäst".

## Klart när

- Migrationen ligger i `supabase/migrations/`, och `db push` och `migration list` stämmer.
- `portal:verify`, `tracking:verify`, `feed:verify` och `db:verify` visar bara ✅.
- tsc är rent i appen och i `portal/`, och `npm run build` i `portal/` går utan fel.
- **Webbläsarprov** (som i brief 102): alla fyra flikarna, Ett köp för ett direktköp och ett nätverksköp (påhittat), Markera som betald, Kör förfallna nu, Hämta nu, ljust och mörkt läge och ett fönster på 760 px. Provdata tas bort efteråt. Daniels tre riktiga köp från telefonprovet rörs inte.
- **Daniel publicerar** den nya versionen på Loopia (samma steg som i rapport 102) och tittar på sidan.

## Rapportera

`docs/briefs/106-rapport.md`:
- Vad som gjordes, per avsnitt ovan.
- Egna beslut, särskilt hur sammanställningen räknas.
- Skärmbilder från webbläsarprovet om det går.
- Fynd utanför uppgiften, utan att åtgärda dem.
- Committa och pusha efter godkänd verifiering, enligt `CLAUDE.md`.
