// Dev-route: visar basskomponenterna (brief 04, Apple-ren) i aktuellt tema, så
// att de kan besiktigas i Expo Go. Nås via dev-länken på Hem (bara i __DEV__).
// Inte en produktskärm, ska bort eller döljas före demo.
import { useEffect, useState, type ReactNode } from 'react';
import { View, Text, ScrollView, ImageBackground, Image } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme, overlay, typography, letterSpacing, spacing, radius, touchTarget, iconSize, logo } from '../theme';
import { useCollections, useProducts, useRetailers } from '../lib/db/hooks';
import { useProductList, type CardItem } from '../lib/db/list';
import { EMPTY_FILTER_STATE } from '../lib/productFilters';
import type { Collection, Retailer } from '../types/catalog';
import { ScreenPlaceholder } from '../components/LoadState';
import { logoFromUrl } from '../components/RemoteLogo';
import { makeLoginStep } from '../components/auth/LoginStep';
import { useSheet } from '../components/Sheet';
import { useSnackbar, type SnackbarIcon } from '../components/Snackbar';
import Button from '../components/Button';
import IconButton from '../components/IconButton';
import Pill from '../components/Pill';
import TextTabs from '../components/TextTabs';
import ProductCard from '../components/ProductCard';
import TopBar from '../components/TopBar';
import EdgeFade from '../components/EdgeFade';
import KroonaLogo from '../components/KroonaLogo';
import NotificationIcon from '../components/NotificationIcon';
import EditorialCard from '../components/EditorialCard';
import SectionTitle from '../components/SectionTitle';
import Icon from '../components/Icon';
import { iconRegistry, type IconName } from '../components/iconRegistry';
import { brandIconRegistry, type BrandIconName } from '../components/brandIconRegistry';
import { LOGO_ASPECT, type LogoComponent } from '../lib/db/logos';
import { setGestureDebug, useGestureDebug } from '../utils/devGestureDebug'; // TEMP-DEBUG-GEST

// Alla ikoner i registren (brief 58), för granskning av systemet.
// Ikongalleriet: -filled-filerna visas som fylld halva bredvid sin ikon, inte som egna rutor.
const ICON_NAMES = (Object.keys(iconRegistry) as IconName[]).filter((n) => !n.endsWith('-filled'));
// Ikoner som ska ha fylld version (docs/ikonlista.md): egen -filled-fil
// (find, folders, notification, verified) eller godkänd kodfyllning för stängda
// former (flikarna home och masonry, bookmark, heart, star). Övriga visas bara som linje.
const FILLED_ICONS = new Set<IconName>([
  'find',
  'folders',
  'notification',
  'verified',
  'home',
  'masonry',
  'bookmark',
  'heart',
  'star',
]);
const BRAND_NAMES = Object.keys(brandIconRegistry) as BrandIconName[];
const DEMO_RATING = { rating: 4.8, reviewCount: 312 };
// Provhöjder för logotypen (brief 45): toppens storlek (ca 18–20) och större.
const LOGO_HEIGHTS = [18, 20, 28, 40] as const;

const STATES = [
  { label: 'Standard' },
  { label: 'Nedtryckt' }, // visas genom att hålla in
  { label: 'Vald', selected: true },
  { label: 'Inaktiv', disabled: true },
] as const;

const PRESS_TABS = ['Alla', 'Kläder', 'Möbler'] as const;
const TABS = ['Alla', 'Kläder', 'Möbler', 'Begagnat', 'Belysning', 'Textil', 'Dekor'] as const;
type Tab = (typeof TABS)[number];

// Dev-sidan läser produkter och logotyper från lib/db som resten av appen
// (brief 87): de 20 första produkterna i katalogordning (brief 96), inte hela katalogen.
const DEV_SELECTION = {};
export default function ComponentsScreen() {
  const products = useProductList(DEV_SELECTION, EMPTY_FILTER_STATE, 'recommended').items;
  const retailers = useRetailers().data;
  const collections = useCollections().data?.collections;
  if (!products || products.length < 3 || !retailers || !collections) return <ScreenPlaceholder />;
  return <ComponentsGallery catalog={{ products: products.slice(0, 20), retailers, collections }} />;
}

type DevCatalog = { products: CardItem[]; retailers: Retailer[]; collections: Collection[] };

type NamedLogo = { name: string; Logo: LogoComponent };
const namedLogos = (items: readonly { name: string; logoUrl?: string }[]): NamedLogo[] =>
  items.flatMap((x) => {
    const Logo = logoFromUrl(x.logoUrl);
    return Logo ? [{ name: x.name, Logo }] : [];
  });

function ComponentsGallery({ catalog }: { catalog: DevCatalog }) {
  const PRODUCTS = catalog.products;
  const [P1, P2, P3] = PRODUCTS;
  // Ljusaste och mörkaste produktfotot (uppmätt medelluminans 0,69 resp. 0,45),
  // för att pröva läsbarheten hos glas på foto i båda teman.
  const PHOTOS = [
    { label: 'ljust foto', source: { uri: P3.imageUrl } },
    { label: 'mörkare foto', source: { uri: P1.imageUrl } },
  ] as const;
  const ALL_RETAILER_LOGO_FILES = namedLogos(catalog.retailers);
  const ALL_COLLECTION_LOGO_FILES = namedLogos(catalog.collections);
  const router = useRouter();
  // Inloggningsarket för granskning (brief 92): ?login=1 öppnar det direkt.
  const sheet = useSheet();
  const { login, snackbar: snackbarKind, thumb } = useLocalSearchParams<{ login?: string; snackbar?: string; thumb?: string }>();
  useEffect(() => {
    if (login === '1') sheet.open(makeLoginStep());
  }, [login]);
  // Snackbarens sorter för granskning (brief 93): ?snackbar=<sort>&thumb=1.
  const devSnackbar = useSnackbar();
  useEffect(() => {
    if (!snackbarKind) return;
    devSnackbar.show({
      icon: snackbarKind as SnackbarIcon,
      text: snackbarKind === 'error' ? 'Det gick inte att spara. Kontrollera uppkopplingen.' : 'Du följer',
      object: snackbarKind === 'error' ? undefined : 'Filippa K',
      thumbUri: thumb === '1' ? P1.imageUrl : undefined,
    });
  }, [snackbarKind, thumb]);
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { scheme, setScheme, colors } = useTheme();
  const [tab, setTab] = useState<Tab>('Alla');
  const [pressTab, setPressTab] = useState<(typeof PRESS_TABS)[number]>('Alla');
  const [topSaved, setTopSaved] = useState(false);
  // Tryckbara vald-exempel: se fylld ikon och "pop" vid markering (brief 09).
  const [demoSaved, setDemoSaved] = useState(false);
  const [demoLiked, setDemoLiked] = useState(false);
  const [fadeBlur, setFadeBlur] = useState(true);
  const gestureDebug = useGestureDebug(); // TEMP-DEBUG-GEST
  // Testbutikens produkter (brief 103): synliga bara för Kroona-admin (RLS).
  const testShop = useProducts({ seller: 'testbutiken' });
  // Test av toppkantens nedre gräns (brief 10). Standard rak.
  const [fadeWave, setFadeWave] = useState(false);
  // iOS 26:s egen scroll-edge-effekt överst. Av som standard, så att bara vår
  // kant syns; på för att jämföra och bekräfta källan till flikarnas toning.
  const [nativeEdge, setNativeEdge] = useState(false);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xxxl }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <IconButton tone="plain" name="back-arrow" accessibilityLabel="Tillbaka" onPress={() => router.back()} />
          <Text style={styles.title}>Komponenter</Text>
          <Pill onPress={() => setScheme(scheme === 'dark' ? 'light' : 'dark')}>
            {scheme === 'dark' ? 'Ljust tema' : 'Mörkt tema'}
          </Pill>
        </View>
        <Text style={styles.hint}>
          Nedtryckt visas genom att hålla in. Växla tema uppe till höger: glas på foto följer temat.
          Toppkanten: scrolla och titta upp mot Dynamic Island, växla Rak/Vågig längst ner.
        </Text>

        <Section title="Produktdetalj">
          <Caption>Öppna en produkt av varje typ. Alla produktkort öppnar också detaljen.</Caption>
          <View style={styles.detailLinks}>
            <Pill onPress={() => router.push('/product/2')}>Nytt och begagnat</Pill>
            <Pill onPress={() => router.push('/product/3')}>Bara begagnat</Pill>
            <Pill onPress={() => router.push('/product/1')}>Bara nytt</Pill>
            {/* TEMP-DEBUG-GEST: diagnosrad för stängningsgesten på Produktdetalj. */}
            <Pill selected={gestureDebug} onPress={() => setGestureDebug(!gestureDebug)}>
              {gestureDebug ? 'Gestdiagnos på' : 'Gestdiagnos av'}
            </Pill>
          </View>
        </Section>

        <Section title="Testbutiken (brief 103)">
          <Caption>
            Testbutikens produkter, för att prova klicket (köp går till testbutik.kroona.com med cid). Syns bara för
            Kroona-admin; säljaren är dold för alla andra.
          </Caption>
          <View style={styles.detailLinks}>
            {testShop.isLoading ? (
              <Caption>Hämtar …</Caption>
            ) : (testShop.data?.products ?? []).length === 0 ? (
              <Caption>Bara för Kroona-admin.</Caption>
            ) : (
              (testShop.data?.products ?? []).map((p) => (
                <Pill key={p.id} onPress={() => router.push(`/product/${p.id}`)}>
                  {p.name}
                </Pill>
              ))
            )}
          </View>
        </Section>

        <Section title="Förslag från dialogen (brief 79)">
          <Caption>Dialogen öppnar inte listan än. Här öppnas den med dialogens tolkning som valda filter (under 1 500 kr, svart, i lager).</Caption>
          <View style={styles.detailLinks}>
            <Pill
              onPress={() =>
                router.push({
                  pathname: '/results',
                  params: { dialog: '1', filters: JSON.stringify({ priceMax: 1500, colors: ['Svart'], inStock: true }) },
                })
              }
            >
              Visa exempel
            </Pill>
          </View>
        </Section>

        <Section title="Hyllrubrik med Visa fler (brief 53)">
          {/* Exempel; i appen har Idéer, Kategorier och Områden länken (brief 54). */}
          <SectionTitle title="Idéer för dig" cta={{ onPress: () => {} }} />
        </Section>

        <Section title="Inloggning (brief 92)">
          <Caption>Inloggningsarket med Apples systemknapp och knappar i storlek medium (44, 17 pt) under fältet. Öppnas också med ?login=1.</Caption>
          <Button size="medium" onPress={() => sheet.open(makeLoginStep())}>
            Öppna inloggningsarket
          </Button>
        </Section>

        <Section title="SVG · Logotyp och notisikon">
          <Caption>
            .svg-filer i temats textfärg (currentColor). Växla tema uppe till höger. Höjd {LOGO_HEIGHTS.join(' / ')} px;
            ™ blir oläsligt vid liten höjd.
          </Caption>
          {LOGO_HEIGHTS.map((h) => (
            <KroonaLogo key={h} height={h} />
          ))}
          <View style={styles.pressRow}>
            <NotificationIcon size={iconSize.md} />
            <NotificationIcon />
            <NotificationIcon color={colors.textSecondary} />
          </View>
        </Section>

        <Section title="Ikoner (brief 57–58)">
          <Caption>
            Alla ikoner i registret (assets/svg/icons) i 24, synlig linje 1,5. Fylld version till
            höger bara för ikoner som ska ha en (egen -filled-fil eller godkänd kodfyllning enligt
            ikonlistan). Växla tema uppe till höger.
          </Caption>
          <View style={styles.iconGrid}>
            {ICON_NAMES.map((n) => (
              <View key={n} style={styles.iconCell}>
                <View style={styles.iconPair}>
                  <Icon name={n} />
                  {FILLED_ICONS.has(n) ? <Icon name={n} filled /> : null}
                </View>
                <Text style={styles.iconName} numberOfLines={1}>
                  {n}
                </Text>
              </View>
            ))}
          </View>
          <Caption>Märkesikoner (assets/svg/brands), egen form och fyllning.</Caption>
          <View style={styles.iconGrid}>
            {BRAND_NAMES.map((n) => {
              const Brand = brandIconRegistry[n];
              return (
                <View key={n} style={styles.iconCell}>
                  <Brand width={iconSize.lg} height={iconSize.lg} color={colors.textPrimary} />
                  <Text style={styles.iconName} numberOfLines={1}>
                    {n}
                  </Text>
                </View>
              );
            })}
          </View>
        </Section>

        <Section title="Logotyper (dummy, brief 47)">
          <Caption>Återförsäljare på mörk platta (samma i båda teman): cirkel 76 och 48, och platta på kort.</Caption>
          <View style={styles.logoGrid}>
            {ALL_RETAILER_LOGO_FILES.map(({ name, Logo }) => (
              <View key={name} style={styles.logoCell}>
                <View style={[styles.logoPlate, styles.logoCircle76]}>
                  <Logo width={76 * logo.plateShare} height={(76 * logo.plateShare) / LOGO_ASPECT} />
                </View>
                <View style={[styles.logoPlate, styles.logoCircle48]}>
                  <Logo width={48 * logo.plateShare} height={(48 * logo.plateShare) / LOGO_ASPECT} />
                </View>
                <Text style={styles.caption}>{name}</Text>
              </View>
            ))}
          </View>
          <Caption>Samlingar (vita, över foto): på mörkt, på ljust foto, och på stort och litet kort.</Caption>
          <View style={styles.logoGrid}>
            {ALL_COLLECTION_LOGO_FILES.map(({ name, Logo }) => (
              <View key={name} style={styles.logoCell}>
                <ImageBackground source={PHOTOS[0].source} style={styles.logoPhoto}>
                  <Logo width={72} height={36} />
                </ImageBackground>
                <Text style={styles.caption}>{name}</Text>
              </View>
            ))}
          </View>
          {/* Alla sex samlingslogotyper på stort, litet och liggande kort (brief 51). */}
          {ALL_COLLECTION_LOGO_FILES.map(({ name, Logo }, i) => (
            <ScrollView key={name} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.logoGrid}>
              <EditorialCard
                variant="portraitLarge"
                title={name}
                subtitle="Av Kroona · 6 produkter"
                imageUrl={PRODUCTS[i % PRODUCTS.length].imageUrl}
                logo={Logo}
              />
              <EditorialCard
                variant="portraitSmall"
                title={name}
                subtitle="6 produkter"
                imageUrl={PRODUCTS[(i + 6) % PRODUCTS.length].imageUrl}
                logo={Logo}
              />
              <EditorialCard
                variant="landscape"
                title={name}
                subtitle="6 produkter"
                imageUrl={PRODUCTS[(i + 12) % PRODUCTS.length].imageUrl}
                logo={Logo}
              />
            </ScrollView>
          ))}
        </Section>

        <Section title="0 · Press (jämför)">
          <Caption>Håll in och släpp: in snabbt, ut med lätt fjäder. Ingen haptik på vanliga tryck.</Caption>
          <View style={styles.pressRow}>
            <IconButton tone="plain" name="bookmark" accessibilityLabel="Press, ikonknapp" onPress={() => {}} />
            <Pill onPress={() => {}}>Pill</Pill>
            <View style={styles.pressCard}>
              <ProductCard {...P2} size="S" menu={false} />
            </View>
          </View>
          <TextTabs items={PRESS_TABS} selected={pressTab} onSelect={setPressTab} />
        </Section>

        <Section title="1 · IconButton (glas)">
          <Caption>Vald = fylld ikon. Tryck för att markera (pop + lätt haptik), tryck igen för att avmarkera.</Caption>
          <View style={styles.pressRow}>
            <IconButton
              tone="plain"
              name="bookmark"
              accessibilityLabel="Spara"
              selected={demoSaved}
              onPress={() => setDemoSaved((v) => !v)}
            />
            <IconButton
              tone="plain"
              name="heart"
              accessibilityLabel="Gilla"
              selected={demoLiked}
              onPress={() => setDemoLiked((v) => !v)}
            />
          </View>
          {PHOTOS.map((photo) => (
            <View key={photo.label} style={styles.photoBlock}>
              <Caption>Över {photo.label}</Caption>
              <ImageBackground source={photo.source} style={styles.photo}>
                <StateRow
                  onPhoto
                  render={(s) => (
                    <IconButton
                      tone="photo"
                      name="bookmark"
                      accessibilityLabel={`Spara, ${s.label}`}
                      selected={'selected' in s}
                      disabled={'disabled' in s}
                      onPress={() => {}}
                    />
                  )}
                />
              </ImageBackground>
            </View>
          ))}
          <Caption>Över ren yta (ljust: surface + line, TODO(design))</Caption>
          <StateRow
            render={(s) => (
              <IconButton
                tone="plain"
                name="bookmark"
                accessibilityLabel={`Spara, ${s.label}`}
                selected={'selected' in s}
                disabled={'disabled' in s}
                onPress={() => {}}
              />
            )}
          />
        </Section>

        <Section title="2 · Pill">
          <Caption>Fylld (standard)</Caption>
          <StateRow
            render={(s) => (
              <Pill selected={'selected' in s} disabled={'disabled' in s} onPress={() => {}}>
                Mode
              </Pill>
            )}
          />
          {PHOTOS.map((photo) => (
            <View key={photo.label} style={styles.photoBlock}>
              <Caption>Glas över {photo.label}</Caption>
              <ImageBackground source={photo.source} style={styles.photo}>
                <StateRow
                  onPhoto
                  render={(s) => (
                    <Pill variant="glass" selected={'selected' in s} disabled={'disabled' in s} onPress={() => {}}>
                      Mode
                    </Pill>
                  )}
                />
              </ImageBackground>
            </View>
          ))}
        </Section>

        <Section title="3 · TextTabs" bleed>
          <Caption inset>Scrollar horisontellt · Inaktiv: Dekor</Caption>
          <TextTabs items={TABS} selected={tab} onSelect={setTab} disabledItems={['Dekor']} />
          <Caption inset>Byt flik: text och understrykning tonar, selection-haptik.</Caption>
        </Section>

        <Section title="4 · ProductCard">
          <Caption>
            Jämför S, M och L: tryck krymper ca 5–7 px på alla, långt tryck lyfter bilden större än
            originalet (L minst), och stängning går i ett steg tillbaka med märket kvar.
          </Caption>
          <Caption>Small · bara bild, radie tile</Caption>
          <View style={styles.row}>
            {[P1, P2, P3].map((p) => (
              <ProductCard key={p.id} {...p} size="S" />
            ))}
          </View>
          <Caption>
            Medium · håll in för menyn, dra till en rad och släpp (haptik: känn efter). Titta på stängningen: bilden ska glida tillbaka utan hopp eller dubbelbild · höger: inaktiv
          </Caption>
          <View style={styles.row}>
            <ProductCard {...P1} {...DEMO_RATING} />
            <ProductCard {...P2} {...DEMO_RATING} disabled />
          </View>
          <Caption>Large · tryck ca 0,985, lyft 1,02</Caption>
          <ProductCard {...P2} {...DEMO_RATING} size="L" featured aspectRatio={4 / 5} />
        </Section>

        <Section title="5 · TopBar" bleed>
          <Caption inset>Produktdetalj · tillbaka + spara, över ljust foto</Caption>
          <ImageBackground source={PHOTOS[0].source} style={styles.topBarPhoto}>
            <TopBar
              tone="photo"
              left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: () => {} }}
              right={[
                {
                  name: 'bookmark',
                  accessibilityLabel: 'Spara',
                  selected: topSaved,
                  onPress: () => setTopSaved((v) => !v),
                },
              ]}
            />
          </ImageBackground>
          <Caption inset>Två åtgärder i glaskapsel, över ren yta</Caption>
          <TopBar
            tone="plain"
            left={{ name: 'back-arrow', accessibilityLabel: 'Tillbaka', onPress: () => {} }}
            right={[
              { name: 'share', accessibilityLabel: 'Dela', onPress: () => {} },
              { name: 'more-horizontal', accessibilityLabel: 'Mer', onPress: () => {} },
            ]}
          />
        </Section>

        <Section title="6 · Toppkant" bleed>
          <Caption inset>
            Scrolla så att foton och ren yta passerar under statusfältet och Dynamic Island. Växla
            med kontrollen längst ner.
          </Caption>
          {PHOTOS.map((photo) => (
            <Image key={photo.label} source={photo.source} style={styles.edgePhoto} />
          ))}
          <View style={styles.edgePlain} />
        </Section>

      </ScrollView>

      {/* Skärmens egen toppkant, bakom statusfält och Dynamic Island. Det är den som testas. */}
      <EdgeFade position="top" blur={fadeBlur} shape={fadeWave ? 'wave' : 'straight'} />
      <Stack.Screen options={{ scrollEdgeEffects: { top: nativeEdge ? 'automatic' : 'hidden' } }} />

      {/* Flytande kontroll för toppkanten. */}
      <View style={[styles.edgeControls, { bottom: insets.bottom + spacing.lg }]}>
        <Pill selected={fadeWave} onPress={() => setFadeWave((v) => !v)}>
          {fadeWave ? 'Vågig' : 'Rak'}
        </Pill>
        <Pill selected={fadeBlur} onPress={() => setFadeBlur((v) => !v)}>
          {fadeBlur ? 'Blur på' : 'Blur av'}
        </Pill>
        <Pill selected={nativeEdge} onPress={() => setNativeEdge((v) => !v)}>
          {nativeEdge ? 'iOS-kant på' : 'iOS-kant av'}
        </Pill>
      </View>
    </View>
  );
}


function Section({ title, bleed, children }: { title: string; bleed?: boolean; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={[styles.section, !bleed && styles.inset]}>
      <Text style={[styles.sectionTitle, bleed && styles.inset]}>{title}</Text>
      {children}
    </View>
  );
}

function Caption({ children, inset }: { children: ReactNode; inset?: boolean }) {
  const styles = useStyles();
  return <Text style={[styles.caption, inset && styles.inset]}>{children}</Text>;
}

type State = (typeof STATES)[number];

function StateRow({ render, onPhoto }: { render: (s: State) => ReactNode; onPhoto?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.states}>
      {STATES.map((s) => (
        <View key={s.label} style={styles.state}>
          {render(s)}
          <Text style={[styles.caption, onPhoto && styles.captionOnPhoto]}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.screenMargin,
    paddingVertical: spacing.sm,
  },
  title: {
    ...typography.title2,
    color: t.colors.textPrimary,
    flex: 1,
  },
  hint: {
    ...typography.caption,
    color: t.colors.textSecondary,
    paddingHorizontal: spacing.screenMargin,
  },
  section: {
    marginTop: spacing.xxl,
    gap: spacing.md,
  },
  inset: {
    paddingHorizontal: spacing.screenMargin,
  },
  sectionTitle: {
    ...typography.label,
    color: t.colors.textSecondary,
    letterSpacing: letterSpacing.caps,
    textTransform: 'uppercase',
  },
  caption: {
    ...typography.micro,
    color: t.colors.textSecondary,
  },
  captionOnPhoto: {
    color: overlay.onPhoto, // på foto: fast vit i båda teman
  },
  // Provyta logotyper (brief 47). Lokala provmått, inte produktmått.
  logoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  logoCell: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: spacing.lg,
  },
  iconCell: {
    width: '25%',
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconPair: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  iconName: {
    ...typography.micro,
    color: t.colors.textSecondary,
  },
  logoPlate: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: overlay.logoPlate,
    borderWidth: 1,
    borderColor: overlay.logoPlateEdge,
    borderRadius: radius.full,
  },
  logoCircle76: {
    width: 76,
    height: 76,
  },
  logoCircle48: {
    width: 48,
    height: 48,
  },
  logoPhoto: {
    width: 100,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  pressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  pressCard: {
    width: touchTarget * 2,
  },
  photoBlock: {
    gap: spacing.sm,
  },
  photo: {
    padding: spacing.lg,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  states: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  state: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.gutter,
  },
  topBarPhoto: {
    paddingVertical: spacing.xl,
  },
  detailLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  edgeControls: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  edgePhoto: {
    width: '100%',
    aspectRatio: 4 / 5,
  },
  // Ren bakgrund under toppkanten, minst en skärmhöjd att scrolla förbi.
  edgePlain: {
    height: spacing.xxxl * 10,
    backgroundColor: t.colors.bg,
  },
}));
