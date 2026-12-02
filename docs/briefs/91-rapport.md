# Rapport brief 91: vad en gäst kan göra, publik/privat profil och handle

Det som byggdes:
- Egna listor och att följa personer kräver nu ett riktigt konto.
- Profilen kan vara publik eller privat.
- Handle hanteras i Inställningar med en kontroll medan man skriver.
- Apple-knappen är byggd med designsystemet inom Apples riktlinjer.
- Notispricken är röd i båda temana.

Status:
- `tsc --noEmit` är utan fel.
- Metro visar inga nya varningar, bara de två som fanns före brief 87.
- `npm run db:verify` ger bara ✅ (88 kontroller).
- Allt är committat och pushat, en commit per del.

**Viktigt:** `.svgrrc` är ändrad, så din Metro måste startas om med `npx expo start --clear` för att pricken ska bli röd.

## Vad som byggdes

| Commit | Del | Vad |
|---|---|---|
| `405149b` | 1. Databas | **Restriktiva regler:** en gäst kan inte skapa listor och inte följa personer. Befintliga listor kan ändras och tas bort. <br>**Läsregeln för samlingar:** en publik samling som ägs av en användare syns för andra bara när ägarens profil är publik (`private.profile_is_public`). <br>**Handle:** `handle_set_by_user` gör att ett eget handle aldrig fylls om automatiskt, och `handle_available` svarar `ok`, `taken`, `invalid` eller `length`. <br>**`db:verify`:** nya kontroller för reglerna och för handle. <br>Commiten innehåller också briefen, beslut 3 i `fas05-datamodell.md`, raden i `idebank.md` och din `notification-filled.svg`. |
| `eda8537` | 2. Gäster i appen | **`useRequireAccount`** öppnar inloggningsarket med en rad om varför och fullföljer handlingen efteråt. Det gäller: <br>• "+" och tomläget i Sparat (inloggningen ersätts av Skapa). <br>• "Ny samling" i "Spara i …" (pushat steg, sedan Skapa, och produkten läggs i listan). <br>• Följ på Profildetalj och i `ProfileCard`. <br><br>**Övrigt:** <br>• "Spara i …" visar bara Sparade produkter för en gäst. <br>• Att sluta följa är fritt. <br>• Ändringar i användardatan läser kontot från sessionen när de skickas, så att handlingen efter en ihopslagning hamnar på rätt konto. <br>• Den mjuka frågan är borttagen, och dess nyckel tas bort vid start. |
| `97b2045` | 3. Profil och handle | **Inställningar → Konto** (riktiga konton): växeln "Publik profil" med en hjälptext under, och raden "Användarnamn". Raden öppnar ett fält som kontrollerar tecken och längd direkt och om namnet är ledigt efter 400 ms. <br>**"Gör profilen publik"** (ersätter handle-arket från 89): visar namn och @handle, som inte kan ändras där, med en länk till Inställningar. Bekräftelsen gör profilen publik och sparar samlingen. |
| `a064f8d` | 4. Apple, knapp, `danger` | **`AppleButton`:** designsystemets pill i storlek medium, med Apples logotypfil och texten "Fortsätt med Apple". Ren svart knapp i ljust tema och ren vit i mörkt. Apples komponent används inte längre. <br>**`Button`:** storleken `medium` (44 hög, titel 19). Den används också för "Skicka kod" och "Logga in" i arket. <br>**Tokens och prick:** `danger`, `appleButton` och `onAppleButton` i temat. Notispricken ritas i `danger` via `accentColor`. <br>**Dokument och dev-sidan:** `design.md` och `designsystem.md` är uppdaterade, och dev-sidan visar knapparna. |
| `83e468e` | 5. Platshållare | **`useProfileDisplay`** har ett läge `loading`. <br>• **Profil** visar en lugn platshållare för namnet i stället för "Gäst". <br>• **Hem** visar en tom avatar och hälsningen utan namn. |
| (denna) | 6. Dokument | `fas05-datamodell.md` (Tillägg vid bygget), `plan.md` och den här rapporten. |

**Verifierat:**
- **Med `db:verify` (API:t):**
  - En gäst kan varken skapa en lista eller följa en person.
  - En gäst kan spara och följa ett varumärke.
  - En privat profils publika samling syns inte för ett annat konto, men syns igen när profilen blir publik.
  - `handle_available` svarar `taken`, `ok`, `invalid` och `length`.
  - Ett eget handle fylls inte om.
- **I simulatorn:**
  - Den röda pricken i ljust och mörkt tema.
  - Apple-knappen och `medium`-knappen i båda temana (dev-sidan).
  - Profil för en gäst.

## Mina egna beslut

1. **`danger`:** `#C8231A` i ljust tema (5,2:1 mot `bg`, 5,7:1 mot `surface`) och `#FF6159` i mörkt (6,1:1 och 5,4:1). Båda klarar AA för text och grafik. De destruktiva valen från 90 använder systemets `Alert` och hade ingen hårdkodad färg, så där ändrades inget.
2. **Apple-knappen:**
   - Pill och tryckrespons som `Button`, med höjden 44 och titeln 19 (43 %, Apples proportion).
   - Ren svart eller vit yta. Apples riktlinjer kräver svart eller vit, och temats `textPrimary` är inte helt svart eller vit.
   - Logotypfilen ritas i knappens höjd vid vänsterkanten, med 24 luft till höger och minst 144 bred.
   - Knappen är lika stor som e-postens knappar. Den är inte i full bredd, eftersom knappar i designsystemet aldrig är det.
3. **Notispricken:** `#111111` i din SVG-fil byts mot `accentColor` i `.svgrrc`. Ingen annan ikon använder den färgen.
4. **Texter:**
   - **Varför-raderna i inloggningsarket:** "Du behöver ett konto för att skapa samlingar och önskelistor." / "Du behöver ett konto för att följa personer."
   - **Inställningar:**
     - Växeln "Publik profil", med hjälptexten "Andra kan se ditt namn, ditt användarnamn och dina publika samlingar." eller (privat) "Bara du ser dina samlingar, även de som är märkta Publik."
     - Raden "Användarnamn".
     - Snackbar: "Din profil är publik" / "Din profil är privat".
   - **Användarnamn-fältet:** "Ledigt", "Användarnamnet är upptaget.", "Använd bara a–z och 0–9." och "Använd 2–30 tecken". Snackbar: "Ditt användarnamn är nu @…".
   - **Publiceringsarket:** "Gör profilen publik", "Din profil blir publik så att samlingen kan visas. Så här syns du:", "Ändra i Inställningar" och "Gör publik".
5. **Platshållaren i Profil:** ett textblock i `placeholder`-färg i namnradens höjd, och en tom avatar. På Hem syns den tomma avataren och hälsningen utan namn.
6. **`fetchCollections` behåller filtret på ägarens slug.** RLS räcker inte här: riktiga konton har ingen profilsida (slug) och ska inte visas som "personers samlingar" i katalogen.
7. **Efter inloggningen:**
   - Följ använder en uttrycklig `followPerson`, i stället för att växla från ett läge som kan vara gammalt.
   - Skapa ersätter inloggningsarket i Sparat, och pushas i "Spara i …".

## Testlista för Daniel på telefonen

**Förberedelse:** starta Metro med `npx expo start --clear`.

1. **Apple-knappen:**
   - Inloggningsarket ska visa den nya svarta knappen (ljust tema) eller vita (mörkt).
   - Logga in med Apple som gäst. Det ska fungera som i 89.
2. **Gäst och lista:**
   - Som gäst, tryck "+" i Sparat. Inloggningsarket ska visa raden om listor.
   - Efter inloggningen ska Skapa öppnas.
3. **Gäst och "Spara i …":**
   - Långt tryck på bokmärket ska bara visa Sparade produkter.
   - "Ny samling", sedan inloggning, sedan Skapa. Produkten ska hamna i listan.
4. **Gäst och personer:**
   - Följ på en profil ska öppna arket. Efter inloggningen ska du följa personen.
   - Att sluta följa ska fungera utan konto.
5. **Gäst, utan konto:** spara en produkt och följ ett varumärke. Det ska fungera utan konto.
6. **Privat profil:**
   - Stäng av Publik profil i Inställningar → Konto.
   - Gör en samling publik. "Gör profilen publik" ska visas med namn och @handle, och "Ändra i Inställningar" ska leda dit.
7. **Användarnamn:**
   - Skriv ett upptaget namn, till exempel `majalind`. Det ska visas som upptaget efter en kort paus.
   - Skriv versaler och tecken som `ab-c`. Då ska regeln för tecken visas.
   - Ett ledigt namn ska gå att spara.
8. **Notispricken:** röd i båda temana.
9. **Start som riktigt konto:** Profil ska visa platshållaren en kort stund, inte "Gäst".

## Fynd utanför uppgiften

- **Testkörningarna nådde Supabases gräns** för anonym inloggning (30 per timme per IP). `db:verify` skapar cirka tio anonyma konton per körning, så körningar tätt efter varandra kan slå i taket.
- **Ett anonymt konto skapades kl. 11:19** (`0eaba0ea`). Det kommer inte från mina skript, utan är troligen din telefon efter utloggning eller radering.
- **`ProfileCard` och Profildetalj visar personens följarsiffra som dummy.** Den ändras inte när man följer.
- **`app/_layout.tsx` anropar fortfarande `installDismissThresholds()`,** medan `CLAUDE.md` beskriver patchen med andra namn än patchfilen. Det bör ses över.
