# Rapport brief 116: lager före frakt i butiksraden, slut i lager sist

Klar 2026-12-07. En commit efter grön tsc, Metro (`expo export --platform ios`), `db:verify` och `feed:verify`. Ingen migration.

**Kvar för dig:** testa på enheten i ljust och mörkt läge:
- **H&M Red Runner Sneaker:** ska visa "Slut i lager · Fri frakt" under priset.
- **Oak Coffee Table:** Royal Designs erbjudande är slut och ska ligga sist i Köp hos.
- **Större textstorlek:** frakten ska försvinna ur raden och stå under Leverans när raden fälls ut.

## Vad som gjordes
- **Under priset står lagret först** ("Slut i lager", "Få kvar") och frakten efter, t.ex. "Få kvar · Fri frakt" och "Slut i lager · Frakt 49 kr".
  - **Om båda ryms:** `OfferRow` mäter den hopslagna texten med en dold rad i bredden `offerRow.noteMaxWidth` (160, ny token). Ryms den på en rad visas båda.
  - **Om de inte ryms:** bara lagret visas. Frakten flyttar först i den utfällda delen som Leverans (`shippingFact`), så att den inte syns två gånger.
  - **Tills mätningen är klar** visas bara lagret, så att raden inte hoppar från två delar till en.
  - **Utan lagervarning:** frakten, som förut. "Få kvar" visas fortfarande bara när källan anger det (brief 114).
  - **Skärmläsaren** läser alltid både lager och frakt.
- **Lagervarningen står alltid i raden**, så Lager i den utfällda delen visar bara I lager.
- **Slut i lager sorteras sist** i sin lista, oavsett pris och oavsett om "Inkl. frakt" är på eller av (`compareOffers` i `lib/offerShipping.ts`).
  - Inom slut-gruppen gäller samma ordning som för övriga.
  - Okänt lager räknas inte som slut.
  - Bland begagnat ligger en tjänst vars alla erbjudanden är slut sist.
- **Kontroll** (`scripts/verify-shipping.ts`): ett slutsålt erbjudande som är billigast ligger ändå sist, både med "Inkl. frakt" av och på, och okänt lager räknas inte som slut.

## Avvikelser från briefen
- **"Ryms" betyder här inom 160 pt under priset,** inte radens hela bredd. Prisdelen har ingen fast bredd, så den skulle annars växa och klippa signalerna. Vid normal textstorlek ryms alla kombinationer i datan, och vid större text vinner lagret.
- **Seedens H&M-produkt prövar inte sorteringen.** Red Runner Sneaker har bara H&M:s erbjudanden, och alla är slut. Den visar "Slut i lager · Fri frakt" (699 kr når gränsen för fri frakt över 500 kr). Sorteringen syns på Oak Coffee Table, där Royal Designs slutsålda erbjudande ändå är dyrast. Fallet där det billigaste är slut täcks av kontrollen.
- **Inte testat på enhet.**

## Dokument
- `docs/wireframes.md` §1 och `docs/design.md` §8b: lager före frakt och slut i lager sist.
- `docs/designsystem.md` §27: de nya props och token `noteMaxWidth`.
