# Rapport brief 122: typografi, tweakar efter test av Google Sans Flex

Klar 2026-12-14. En commit efter grön tsc, Metro (`expo export --platform ios`), `db:verify` och `feed:verify`. Portalen är inte rörd.

**Kvar för dig:** bedöm provet på enheten.
- **Hem:** hälsningen, Samlingar för dig och Områden.
- **Hitta och Kategorivyn:** kategorikorten.
- **Produktkort i flödet och Följer:** namn och pris.
- **Produktdetalj:** priset, se "Egna beslut".

## Vad som fick 600 (för att kunna backa enskilt)

| Token / stil | Förut | Nu | Var den syns | Backa |
|---|---|---|---|---|
| `typography.editorialLarge` | 500 | 600 | `EditorialCard` `titleLarge`: stora stående bildkort | `theme/typography.ts`, `fontFamily` → `fonts.ui500` |
| `typography.editorialMedium` | 500 | 600 | `EditorialCard` `titleMedium`: liggande bildkort (idékort, Fortsätt där du var) | samma |
| `typography.editorialSmall` | 500 | 600 | `EditorialCard` `titleSmall` och `titleProminentSmall`: små bildkort, områdeskort, kategorikort i Kategorivyn, Alla kategorier och Hitta, mixkort | samma |
| `typography.displayOnPhoto` (ny) | (`display` 500) | 600 | `EditorialCard` `titleProminent`: stora samlingskort utan logotyp (Samlingar för dig) | `components/EditorialCard.tsx`: `titleProminent` tillbaka till `...typography.display` |
| `typography.price` | 500 | 600 | `ProductCardText` (alla produktkort, "kr" ärver), och Produktdetaljens pris (`app/product/[id].tsx`, `price`) | `theme/typography.ts`, `price` → `fonts.ui500` |

**Övriga ändringar:**
- **`typography.greeting`:** 400 → 500 (`components/Header.tsx`, hälsningen på Hem).
- **`typography.productName`** 15/19 och **`productNameLarge`** 17/21 är nya tokens (400). `ProductCardText` använder dem för namnet: `styles.name` och `TEXT_SIZES` M och L. Priset behåller sin radhöjd 22, och `body` är oförändrad.

## Ändrade filer
- **`theme/typography.ts`:** vikterna ovan och de nya tokens `displayOnPhoto`, `productName` och `productNameLarge`.
- **`components/EditorialCard.tsx`:** `titleProminent` använder `displayOnPhoto`.
- **`components/ProductCardText.tsx`:** namnets radhöjd via tokens. Kommentaren är uppdaterad.
- **`docs/design.md` §4:**
  - Undantagen: text på foto 600, priset 600 och produktnamnens tokens.
  - Tabellen: `greeting` 500, `price` 600, editorial 600, och nya rader för `displayOnPhoto` och `productName`/`productNameLarge`.
  - Stycket om stora titlar.
- **`docs/designsystem.md`:** produktkortens gemensamma stil (namn, pris och radhöjd), samlings- och områdeskorten (600 på foto) och hälsningen.

## Egna beslut
- **De tre editorial-stilarna ändrades direkt.** De används bara i `EditorialCard`, och där bara på foto. Alla användare (samlings-, område-, kategori-, idé-, mix- och fortsätt-kort, och HeroRow via EditorialCard) är bildkort.
- **`display` fick en fotovariant** (`displayOnPhoto`), eftersom `display` också används på ren yta, till exempel som sidrubrik.
- **Priset ändrades på tokennivå** (`price`), som briefen anger. Det gör att också **Produktdetaljens pris** (20/24) blir 600, inte bara produktkorten. Vill du ha 500 kvar där: låt `price`-stilen i `app/product/[id].tsx` sätta `fontFamily: fonts.ui500`, eller gör en egen token.
- **"kr" behövde ingen ändring.** Det är en nästlad `Text` i priset och ärver vikten. Det gäller både produktkort och Produktdetalj.

## Inte ändrat (kandidater om fototexten ska vara konsekvent)
Andra texter på foto som briefen inte räknar upp har jag inte rört:
- **Namnet i hero på profil- och partnersidor** (`ProfileHero`).
- **Titeln på varumärkeskortet** (`PartnerCard`).
- **Badge och text i `HeroRow`** utanför EditorialCard.

## Avvikelser
- **Inte testat på enhet.**
