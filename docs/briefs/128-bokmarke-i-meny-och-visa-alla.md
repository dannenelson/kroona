# Brief 128: bokmärket i produktens kontextmeny, och Visa alla vid rubriken

*Från Claude (UX-tråden), 2026-12-15. Beslut: Daniel, 2026-12-15, efter test av brief 127.*

## 1. Bokmärket i kontextmenyn på produktkort
- **Problem:** menyvalet visar en ifylld bokmärkesikon så fort produkten ligger i någon samling. Då kan det stå "Spara" bredvid en ifylld ikon.
- **Regel:** i kontextmenyn styr valet bara **Sparade produkter**, så ikonen ska spegla bara det.
  - Ligger produkten i Sparade produkter: ifylld ikon och texten "Sparad", som i dag.
  - Annars: ofylld ikon och texten "Spara", även om produkten ligger i en eller flera samlingar.
- **Produktdetalj ändras inte.** Där får bokmärket vara ifyllt även när produkten bara ligger i samlingar, eftersom knappen där har fler funktioner.
- Gäller alla ställen som använder samma kontextmeny för produkter (kort i listor, hyllor och dialogens hylla).

## 2. Visa alla till höger om rubriken (Sparat → Följer)
- Flytta "Visa alla" från raden under de tre senaste till **höger om sektionsrubriken**, där "Visa fler" låg tidigare. Använd samma stil och plats som den länken hade.
- Texten är **"Visa alla"**. Visas bara när det finns fler än tre.

## 3. Rubriker i listvyerna
- Listvyerna från Visa alla får rubrikerna:
  - "Varumärken du följer"
  - "Butiker du följer"
  - "Personer du följer"
  - "Områden du följer"
  - "Samlingar du följer"
- Sektionsrubrikerna i Följer ändras inte.

## Docs
Uppdatera wireframes.md (Sparat/Följer och listvyerna) och designsystem.md, där kontextmenyn och bokmärket beskrivs.

## Kontroll
- tsc, Metro, db:verify och feed:verify ska vara gröna.
- Testlista för Daniel i rapporten.

Rapport: `docs/briefs/128-rapport.md`.
