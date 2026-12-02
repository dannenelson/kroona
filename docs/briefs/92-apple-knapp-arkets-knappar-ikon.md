# Brief 92 — Apples systemknapp, arkets knappar och appikonen

**Mål:** Apple-knappen ser ut som i andra appar. Arkets övriga knappar har normal textstorlek. Appikonen från Icon Composer används i iOS-bygget.

**Fas:** 0.5, steg C (rättelse efter 91). Själva designen av inloggningsarket (rubrik, avsändare, bild) görs separat och ingår inte här.

---

## Läs först

- `docs/briefs/91-rapport.md`, `components/auth/` (AppleButton, inloggningsarket), `components/Button` och knappstorleken `medium` från 91
- Expos dokumentation för `expo-apple-authentication` (SDK 58): `AppleAuthenticationButton`, `buttonType`, `buttonStyle`, `cornerRadius`
- `app.json`, och Expos dokumentation för `ios.icon` med en `.icon`-fil från Icon Composer

Ingen Plan Mode behövs. Det här är en liten rättelse. Stanna och fråga bara om något nedan inte går.

---

## Gör

### 1. Apple-knappen: systemets egen
- Ersätt den egna `AppleButton` från 91 med `AppleAuthenticationButton`:
  - `buttonType`: `CONTINUE` (systemet skriver "Fortsätt med Apple" på enhetens språk).
  - `buttonStyle`: `BLACK` i ljust tema och `WHITE` i mörkt.
  - `cornerRadius`: halva höjden (pill, som designsystemets knappar).
  - Höjd 44 (`control.mediumHeight`), samma bredd som e-postens knapp.
- Inloggningen i `lib/auth.ts` ändras inte.
- Ta bort den egna Apple-knappen och typografinivån på 19 pt från 91 om inget annat använder dem. Logotypfilerna i `assets/logos/` får ligga kvar.

### 2. Arkets övriga knappar
- `medium` (höjd 44) får **samma textstorlek och vikt som designsystemets vanliga knapp** (17 pt). 43 %-regeln gäller bara Apples egen knapp, som systemet nu ritar.
- **"Skicka kod"** och **"Logga in"** sitter direkt under fältet, inte längst ned i arket.
- `docs/designsystem.md`: uppdatera beskrivningen av `medium`.

### 3. Appikonen
- Daniel lägger `.icon`-filen från Icon Composer som `assets/app.icon`. Finns den: sätt `expo.ios.icon` till `./assets/app.icon` i `app.json`. Finns den inte: gör allt annat och skriv det i rapporten.
- Ikonen syns först i ett riktigt bygge (steg F), inte i Expo Go. Kör `npx expo config --type public` och visa att `ios.icon` pekar rätt.
- Android ändras inte.

### 4. Rapport
Spara rapporten som `docs/briefs/92-rapport.md` och committa den. Skriv i chatten bara en kort sammanfattning och sökvägen.

## Klart när

- [ ] `tsc --noEmit` utan fel och Metro utan nya varningar.
- [ ] Skärmdump av arket i ljust och mörkt tema i simulatorn: systemets Apple-knapp i pill-form, "Skicka kod" direkt under fältet med 17 pt.
- [ ] Committat och pushat.
