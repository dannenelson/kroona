// Rörelse (docs/design.md §0 och §8). Reduce motion ska alltid respekteras.
export const motion = {
  duration: { fast: 150, base: 250, slow: 400 },
  easing: [0.2, 0, 0, 1] as const,
  spring: { damping: 20, stiffness: 220, mass: 1 },
  /** Nedtryckt: djupare yta (colors.pressed) plus nedskalning. */
  pressedScale: 0.96,
  /** Nedtryckt i navigationen. */
  navPressedScale: 0.92,
  /** Lyft kort i kontextmenyn: alltid större än originalet (S och M). */
  liftScale: 1.04,
  /** Lyft för det största kortet (L): minst, men fortfarande märkbart. */
  liftScaleLarge: 1.02,
  /** Tryck på kort i pixlar (brief 07): total krympning i bredd, så att stora
   *  kort inte tappar fler pixlar än små. Skalan kläms mellan min och max. */
  pressInsetPx: 4,
  pressScaleMin: 0.975,
  pressScaleMax: 0.99,
  /** Inaktiv. */
  disabledOpacity: 0.35,
  /** Bilden på ett kort som inte längre säljs (brief 111, egna listor): nedtonad
   *  men läsbar i båda lägena (0,35 blev för mörk mot mörk bakgrund). */
  unavailableOpacity: 0.5,
  /** Nedtryckt text-flik (text utan yta). */
  pressedTextOpacity: 0.55,
  /** Produktlistan medan ett nytt resultat hämtas efter filter- eller sorteringsbyte (brief 95). */
  refreshingOpacity: 0.5,
  /** Tryck in: snabb, mjuk övergång till nedtryckt (ms). */
  pressIn: 90,
  /** Släpp: lätt fjäder tillbaka. */
  pressOutSpring: { damping: 14, stiffness: 320, mass: 0.6 },
  /** Text-flikar: tonar text och understrykning vid flikbyte (ms). */
  tabFade: 160,
  /** Understrykningen växer från mitten från denna bredd. */
  tabUnderlineFrom: 0.6,
  /** IconButton vald: ikonen "poppar" 1 → popScale → 1 (bara vid markering). */
  popScale: 1.15,
  popIn: 90,
  popSpring: { damping: 10, stiffness: 300, mass: 0.6 },
  /** Snackbar (brief 33, ersätter toast): hur länge den syns (ms), hur långt den
   *  glider in (px) och hur långt den måste svepas nedåt för att försvinna. */
  snackbar: { duration: 4000, slide: 24, dismissDistance: 24 },
  /** Sheet (brief 33): helskärmslager med miniflöden. In/ut (ms), hur långt
   *  innehållet stiger in (px), byte mellan steg (ms, px) och hur långt en
   *  swipe nedåt måste gå för att stänga (px). Minska rörelse: bara tonning. */
  sheet: { open: 280, close: 220, rise: 24, step: 220, stepShift: 24, dismissDistance: 120 },
  /** Kort-sheet (brief 40): snapp mellan 2/3 och full höjd med `spring`; släpp
   *  under 2/3 stänger efter `dismissDistance` (px) eller med fart över
   *  `snapVelocity` (px/s), då kortet flyger ut på `flyOut` ms. */
  sheetCard: { dismissDistance: 80, snapVelocity: 800, flyOut: 200 },
  /** Produktdetalj: informationen tonas in under övergångens sista del (progress 0,75 → 1). */
  detailRevealFrom: 0.75,
  /** Parallax på hero (Samlings- och Partnerdetalj, brief 65): bilden rör sig så här mycket av scrollen. */
  parallax: 0.5,
  /** Hierarkirörelsen (spik brief 18): zoomens fjädrar, bibliotekets
   *  Specs.Zoom-värden (öppna lugnt, stäng med kort efterfjädring). */
  zoomSpec: {
    open: { stiffness: 1000, damping: 500, mass: 3, overshootClamping: false },
    close: { stiffness: 1100, damping: 98, mass: 3, overshootClamping: false },
  },
  /** Stängning vid släpp (Produktdetalj): biblioteket stänger om
   *  förflyttning/skärmhöjd + hastighet/skärmhöjd × detta > 0,5 (fast tröskel i
   *  react-native-screen-transitions). 1,0 gör att ett lugnt drag på ca 20–25 %
   *  stänger, ett kort (< 10 %) fjädrar tillbaka och flick följer riktningen.
   *  Bibliotekets standard är 0,3. */
  dismissVelocityImpact: 1.0,
  /** Distansbaserad stängning (kräver patchen av react-native-screen-transitions,
   *  se CLAUDE.md): ett drag nedåt på minst så här många px stänger vid släpp,
   *  som Pinterest (ca 50 px), om man inte flickar tillbaka uppåt snabbare än
   *  dismissCancelVelocity (px/s). Kortare drag avgörs av regeln ovan. */
  dismissMinDistance: 45,
  dismissCancelVelocity: 300,
  /** Aktivering av stängning nedåt (patchat bibliotek): ingenting avgörs förrän
   *  fingret rört sig så här många px; sedan aktiveras gesten om rörelsen är
   *  mer nedåt än i sidled (|dy| > |dx|, ca 45°), annars avvisas den.
   *  Biblioteket: 10 px nedåt och avvisning vid 20 px sidled (1 px sidled först
   *  avvisade direkt). */
  dismissActivationDistance: 7,
  /** Skärmen bakom Produktdetalj ligger lätt INZOOMAD (1 → 1,05 vid öppning,
   *  tillbaka mot 1 när man drar/stänger). Dämpningen är mörkare än
   *  bibliotekets standard (0,9375 utzoomad, svart 0,45), närmare Pinterest. */
  zoomBackgroundScale: 1.05,
  /** Detaljvy utan källa att zooma från (brief 124), t.ex. varumärkesraden på
   *  Produktdetalj eller Säljs hos: skärmen tonas in från lätt förminskad, följer
   *  fingret under stäng-gesten och tonas ut. Minska rörelse: bara opacitet. */
  detailNoSourceFromScale: 0.96,
  zoomBackdropOpacity: 0.65,
  /** Remsa vid vänsterkanten där kantswipe stänger Produktdetalj. */
  dismissEdgeWidth: 24,
  /** Lightbox (brief 19): nypzoom 1–4x, dubbeltryck växlar 1x ↔ 2,5x,
   *  bilden fjädrar tillbaka till 1x under 1x. */
  lightboxMaxZoom: 4,
  lightboxDoubleTapZoom: 2.5,
  /** Lightboxens sammanlagda mörkhet över detaljvyn (brief 26–27): ett enda
   *  lager, man ska bara ana detaljvyn bakom. */
  lightboxBackdropOpacity: 0.94,
  /** Lightboxens öppning/stängning (brief 22): ren fade med mycket lätt skala,
   *  ingen zoom från heron. Swipe ned följer fingret och tonar ut. */
  lightboxFade: {
    open: { duration: 240 },
    /** Stängning (brief 23): längre än öppningen och ease-out (easeOutQuad som
     *  bezier), så att den börjar i fingrets fart och landar mjukt. */
    close: { duration: 320 },
    closeEasing: [0.25, 0.46, 0.45, 0.94] as const,
    fromScale: 0.96,
    /** Opacitet vid stängning/drag = 1 − (1 − p)^k: ligger kvar längre och landar
     *  mjukt i slutet. Backdropen har högre k: den lämnar långsammare än bilden, så
     *  att det aldrig blinkar ljust. Öppningen är linjär som förut. */
    closeOpacityCurve: 1.5,
    closeBackdropCurve: 2,
  },
  /** Swipe ned/upp i lightboxen (brief 24, egen gest, som Apple Foto): bara den
   *  aktiva bilden följer fingret och krymper svagt; bakgrunden tonas med avståndet. */
  lightboxDismiss: {
    /** Stäng vid släpp efter denna andel av skärmhöjden … */
    distance: 0.12,
    /** … eller med minst denna fart (px/s). Också lägsta utfart efter släpp. */
    velocity: 800,
    /** Bakgrunden är borta (och bilden minst) vid denna andel av skärmhöjden. */
    fadeDistance: 0.4,
    minScale: 0.85,
    /** Efter släpp flyger bilden tillbaka till sin plats i heron (brief 131), ms. */
    flyBackDuration: 340,
    /** Minska rörelse, eller när heronens läge är okänt: bilden tonar bort på plats, ms. */
    fadeDuration: 220,
  },
  /** Bläddring i lightboxen: släpp med minst denna fart (px/s) byter bild även under halva bredden. */
  pageFlickVelocity: 500,
  /** Färgbyte (brief 117): så länge väntar bytet på att den nya produktens bild
   *  förladdas; sedan byts den ändå (tumnageln står som platshållare). */
  swapPrefetchMs: 800,
  /** Äldre tryck-feedback för komponenter som inte gjorts om än. */
  pressedOpacity: 0.8,
  /** Långt tryck öppnar kontextmenyn. */
  longPressMs: 450,
  /** Kontextmenyn: lyft kort och meny fjädrar in, stängning samma väg tillbaka. */
  menuSpring: { damping: 18, stiffness: 260, mass: 1 },
  /** Menyn växer från kortet: startskala och glidavstånd (px) mot kortet. */
  menuEnterScale: 0.6,
  menuOffset: 12,
  /** Stängning utan fjäder (reduce motion, och bakgrundens toning). */
  menuFadeDuration: 180,
  /** Shimmer på skelettets block (brief 107): ett ljusare diagonalt band sveper
   *  över skärmen på `sweep` ms, paus `pause` ms, upprepas. Samma fas för alla
   *  block (bandet räknas i skärmkoordinater). `angle` är bandets lutning (grader),
   *  `band` dess bredd (px). Minska rörelse: ingen svepning, blocken pulserar i
   *  opacitet ned till `pulseMinOpacity` och tillbaka, `pulse` ms per halva. */
  shimmer: { sweep: 1400, pause: 600, angle: 20, band: 140, pulse: 1100, pulseMinOpacity: 0.6 },
  /** Sökläget (brief 53) tonar in och ut över skärmen man kom från. */
  searchFade: { open: { duration: 200 }, close: { duration: 180 } },
} as const;
