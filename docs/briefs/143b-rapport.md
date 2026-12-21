# Rapport brief 143b: profiltoppen utan omslagsbild vänsterställd

*2026-12-21. tsc och Metro gröna. Appen är inte provad i simulatorn eller Expo Go.*

## Gjort
- **Profildetalj (`app/profile/[id].tsx`):** toppen utan omslagsbild har samma uppbyggnad som med omslagsbild.
  - Avataren 96 står vid sidmarginalen och knappen (samma `Pill`) till höger på samma rad, med nederkanterna i linje. Raden ligger direkt under tillbakapilen, som har tonen `theme`.
  - Texten är vänsterställd under, med samma avstånd i båda lägena.
- **Gemensamma vyer:** båda lägena ritas av samma vyer och stilar (`topBody`, `topRow`, `topText`).
  - Covern lägger bara till `ProfileHero` ovanför, överlappet (`overlap`) och ringen (`ring`, `ringButton`).
  - Den gamla centrerade toppen, `SocialRow`s centrerade läge och textjusteringen per läge är borttagna.
- **Zoomen:** avataren är fortfarande zoommålet (samma `Transition.Boundary`).
- **Docs:**
  - `designsystem.md`: Profildetaljens topp *Utan omslagsbild*.
  - `143-rapport.md`: fynd för seed och grant.
- **I commiten:** Daniels `scripts/seed.ts`, migrationen `20261221150000_profile_top_grant.sql` och `wireframes.md`.

## Egna beslut
- **Avataren vid sidmarginalen i båda lägena:** ringen har marginalen `-spacing.xs` till vänster. Utan den hade avataren med omslag stått 4 pt längre in än utan.
- **Knappens nederkant följer avatarens, inte ringens:** med omslag har knappen `paddingBottom: spacing.xs`, lika mycket som ringen.
- **Avstånd under tillbakapilen:** ingen extra luft ovanför avataren utöver tillbakapilens rad (`insets.top + barHeight`). Förut fanns `spacing.lg` till.

## Teststeg (Expo Go)
1. **Person utan omslagsbild** (t.ex. Sara, Ali eller Elin):
   - Avataren ska stå till vänster och Följ till höger på samma rad, direkt under tillbakapilen.
   - Texten ska vara vänsterställd.
   - Zoomen från personraden till avataren och tillbaka ska fungera som förut.
2. **Maja med omslagsbild:** jämför med steg 1. Avataren och texten ska börja vid samma vänsterkant, och avstånden under raden ska vara desamma.
3. **Egen profil utan omslagsbild, privat:**
   - Redigera profil ska stå till höger.
   - "Din profil är privat. Bara du ser det här." ska stå under namnet, vänsterställd.
4. **Egen profil, publik:** raden om privat profil ska vara borta.
5. Gör om stegen i ljust och mörkt tema.
