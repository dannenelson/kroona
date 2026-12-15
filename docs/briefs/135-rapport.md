# Rapport brief 135: Profil som panel från vänster

Klar 2026-12-15 i koden. Inget att köra, ingen migration. Flera delar är inte provade, se "Inte provat".

## Vad som gjordes
- **Panelen** öppnas från avataren på Hem, är 85 % bred och ligger över den nedtonade appen. Den stängs med krysset, tryck utanför eller drag åt vänster.
- **Undersidor i panelen:** Inställningar, Visningsnamn, Användarnamn, Publik profil, Radera konto och Hjälp. De har tillbakapil på kryssets plats, och drag från vänsterkanten går tillbaka.
- **Ut i appen:** Sparade produkter och Mina listor stänger panelen och öppnas sedan. Det gör även Komponenter (dev).
- **Teknik:** panelen är ett eget lager över skärmarna, inte en route, med Reanimated och Gesture Handler (`components/profile/`, `lib/profilePanel.ts`). Inloggningen och snackbaren ligger ovanpå.
- **Borttaget:** `slideFromLeftScreenOptions` och skärmarna `app/me.tsx`, `app/settings.tsx` och `app/placeholder.tsx`. Innehållet är flyttat till panelen.
- **Dokument:** ia-karta, wireframes, design (§8o), designsystem och produkt.

## Kontroller
- tsc, Metro, `db:verify` och `feed:verify` är gröna.
- **Simulator (iOS)** med simulerade tryck och drag, i en kopia av appen med ett påhittat konto. Provat i mörkt tema:
  - stäng med kryss, tryck utanför, långsamt drag och flick; ett kort drag fjädrar tillbaka
  - Inställningar, tillbaka med pil och kantdrag, tryck utanför från en undersida
  - Visningsnamn sparas (mot låtsasdata) och går tillbaka till Inställningar
  - Sparade produkter och Mina listor
- **Ljust tema:** Profil och Inställningar är granskade på skärmbild.
- **Två fel hittades och rättades:** ett drag i sidled över en rad räknades som tryck på raden, och appen bakom gick att nå för skärmläsare.

## Inte provat
- **Minska rörelse:** koden tonar i stället för att glida. En provkörning gick igenom, men jag kunde inte bekräfta att inställningen var på, så den räknas inte.
- **VoiceOver:** att fokus hamnar i panelen och går tillbaka till avataren.
- **Skärmtangentbordet:** att Spara ligger ovanför det på Visningsnamn och Användarnamn. Det visades inte i simulatorn.
- **Gäst:** panelen som gäst, inloggning från den och Radera mina data.
- **Ändringar på riktigt från panelen:** byta visningsnamn, användarnamn och profilbild, slå på Publik profil, radera kontot och logga ut.
- **Tryck på avataren och på namnet** i panelen.
- **"Ändra i Inställningar"** i arket Gör profilen publik. Den ska öppna panelen på Inställningar.
- **Android**, även bakåtknappen.
- **Känslan** i gester och rörelse med riktigt finger.

## Beslut jag tog själv
- **Publik profil** är ett eget steg med växeln i, och raden visar På eller Av, som på canvasen.
- **Radera konto** är ett eget steg som förklarar vad som tas bort. Knappen ställer en sista fråga innan något raderas.
- **På undersidor** gör drag åt vänster ingenting. Där stänger man med tryck utanför, eller går tillbaka först.
- **E-post, Logga in och Logga ut** finns kvar på Profil, fast de inte är med på canvasen.

## Avvikelser
- **Profilbild** öppnar telefonens egen meny, som i brief 133, och inte en sida i panelen.
- **Inloggningen** öppnas som förut i helskärm över panelen.
- **Tema** har kvar växeln direkt på raden. Canvasen visar "Mörkt" med chevron.
- **Notiser, Radera konto och Utvecklare** finns i Inställningar men inte på canvasen.
- **Ordningen i Inställningar** är som förut: Notiser och Om ligger före Konto.
- **Krysset** börjar 8 från kanten som på canvasen. Avataren på Hem börjar på 16. Höjden är densamma.
- **Ikonmått** följer tokens: radikoner 20 (canvasen 22), chevron 16 (18), kryss och pil 24 (22).
- **Avstånd** följer tokens: 12 mellan ikon och text (canvasen 14), 16 under avataren (20).
- **Tillbakapilen** är appens vanliga pilikon, inte canvasens vinkel.

## Oklart
- **Snackbaren** går över hela skärmens bredd, alltså även utanför panelen. Säg till om den ska hålla sig inom panelen.

## Testlista för Daniel
1. **Öppna och stäng** på alla tre sätt: kryss, tryck utanför och drag åt vänster (långsamt och som flick).
2. **Inställningar:** tillbaka med pilen och med drag från vänsterkanten.
3. **Tryck utanför** från Inställningar och från Visningsnamn: hela panelen stängs.
4. **Sparade produkter och Mina listor:** panelen stängs och sidan öppnas.
5. **Visningsnamn och Användarnamn:** Spara syns ovanför tangentbordet. Spara går tillbaka.
6. **Namnet och avataren på Profil:** namnet öppnar Visningsnamn, avataren menyn.
7. **Publik profil:** slå på och av. Raden i Inställningar visar På eller Av.
8. **Gör en samling publik** med privat profil och tryck "Ändra i Inställningar".
9. **Logga ut och in igen** från panelen, och titta på den som gäst.
10. **Radera konto:** öppna steget, tryck på knappen och välj Avbryt.
11. **Båda teman:** ytan, skuggan och den nedtonade appen.
12. **Minska rörelse på:** panelen och undersidorna tonar, inget glider.
13. **VoiceOver på:** fokus hamnar i panelen, appen bakom går inte att nå, och fokus går till avataren när panelen stängs.
