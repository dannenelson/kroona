// Datamodell Fas 0 (brief 12): Produkt / Återförsäljare / Erbjudande.
// Låst beslut (docs/produkt.md): nytt/begagnat är en egenskap hos Erbjudandet,
// inte hos Produkten. Se docs/produkt.md "Datamodell (Fas 0, konkret)".
import type {
  ClothingAgeGroup,
  ClothingGender,
  FurnitureType,
  ProductCategory,
  ProductStyle,
} from './product';

/** Fakta om varan, alla valfria. Visas neutralt (hållbarhet dömer aldrig). */
export interface ProductFacts {
  material?: string;
  madeIn?: string;
  certification?: string;
}

/** Själva varan, oberoende av var den säljs. Inget pris och inget skick. */
export interface CatalogProduct {
  id: string;
  brand: string;
  name: string;
  /** Kanonisk bild (originalet, ~1 080 px: hero och lightbox). */
  imageUrl: string;
  /** Tumnagel av första bilden (~540 px, brief 97): kort, mosaiker och miniatyrer. */
  thumbUrl?: string;
  aspectRatio?: number;
  featured?: boolean;
  /** Hållbarhetsindex 1–5. Saknas = "Ej redovisat" (brief 71): inget löv på kort. */
  sustainabilityScore?: number;
  /** Kundbetyg 0–5 med en decimal (brief 60). Saknas = inget betyg visas. */
  rating?: number;
  /** Antal omdömen bakom betyget. */
  reviewCount?: number;
  /** Märket "Nyhet": nytillkommen i katalogen. Inte skick (det ligger på Erbjudandet). */
  isNewArrival?: boolean;
  /** Fler bilder utöver `imageUrl` (lightboxen, brief 19). */
  images?: string[];
  category: ProductCategory;
  /** Kategorin i trädet (bladets slug, brief 94): Liknande och kategorivyn. */
  categorySlug?: string;
  /** När produkten först lästes in (ISO), för ordningen (brief 94). */
  firstSeenAt?: string;
  style: ProductStyle;
  // Bara kläder
  gender?: ClothingGender;
  ageGroup?: ClothingAgeGroup;
  // Bara möbler
  type?: FurnitureType;
  facts?: ProductFacts;
  /** DUMMYDATA (brief 77): storlekar som finns. Kläder XS–XL, skor EU-storlekar, möbler inga.
   *  Ersätts av varianter i Fas 0.5. */
  /** Storlek (kläder, skor, One size), normaliserade nycklar i storleksordning (brief 109). */
  sizes?: string[];
  /** Mått i cm (B×L, diameter), normaliserade nycklar i storleksordning (brief 109). */
  dimensions?: string[];
  /** DUMMYDATA (brief 77): färger med svenska namn (nycklar i data/colors.ts).
   *  Ersätts av varianter i Fas 0.5. */
  colors?: string[];
  /** Modellen (samma modell i andra färger, brief 99): Produktdetaljs "Finns i N färger" (brief 114). */
  modelId?: string;
}

export type RetailerType = 'brand' | 'store' | 'secondhand';

/** Certifikat (brief 69): namn, valfri utfärdare och en rads förklaring. */
export interface Certification {
  id: string;
  name: string;
  issuer?: string;
  description: string;
}

/** Hållbart initiativ (brief 69): kort titel och en rads beskrivning. */
export interface SustainabilityInitiative {
  id: string;
  title: string;
  description: string;
}

/** Den som säljer eller står bakom varumärket. Det man följer och det Partnerdetalj visar. */
export interface Retailer {
  id: string;
  kind: 'retailer';
  name: string;
  retailerType: RetailerType;
  /** För typ 'brand': varumärkesnamnet som produkterna har i `brand`. */
  brandName?: string;
  description: string;
  values: string;
  presence: { online: boolean; stores: string[] };
  /** Initial(er) som logotyp tills riktiga logotyper finns. */
  initial: string;
  /** Logotyp (adress till en SVG i Storage, brief 87). Saknas: initialer. */
  logoUrl?: string;
  /** Förvald följd i demot (bara data, logiken byggs senare). */
  defaultFollowed?: boolean;
  /** DUMMYDATA (brief 74): antal följare exklusive användaren. Riktig räkning är Fas 1+. */
  followers: number;
  /** Hållbarhetsindex 1–5, samma skala som produkternas `sustainabilityScore` (brief 69). */
  sustainabilityIndex?: number;
  /** DUMMYDATA (brief 117): butiksbetyg 0–5 och antal omdömen. Riktig källa i Fas 1 (spec-forslag B2). */
  rating?: number;
  reviewCount?: number;
  /** Certifikat (brief 69). */
  certifications?: Certification[];
  /** Hållbara initiativ (brief 69). */
  initiatives?: SustainabilityInitiative[];
  /** Varumärke utan ägare (brief 112): sidan byggs ur varumärket (`id` = varumärkets slug),
   *  utan Om, logotyp, certifikat och initiativ; Hållbarhet visar "inte redovisat … än". */
  unowned?: boolean;
}

export type OfferCondition = 'new' | 'used';
/** Prisläge för begagnat: "Fast pris" eller "Auktion, bud från". */
export type OfferPricing = 'fixed' | 'auction';
export type OfferStock = 'in_stock' | 'few_left' | 'out_of_stock';
/** Skickgrad för begagnat (brief 77), A bäst. */
export type OfferConditionGrade = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

/** Koppling Produkt ↔ Återförsäljare: var och hur varan kan köpas. */
export interface Offer {
  id: string;
  productId: string;
  retailerId: string;
  /** Pris i kr. För auktion: lägsta bud. */
  price: number;
  /** Högsta pris bland erbjudandets varianter (brief 131), bara när det är högre än `price`. */
  maxPrice?: number;
  condition: OfferCondition;
  /** Bara begagnat. */
  conditionNote?: string;
  /** Bara begagnat. */
  pricing?: OfferPricing;
  /** Bara som källan anger det (brief 114); saknas = okänt, och appen säger inget om lagret. */
  stock?: OfferStock;
  /** DUMMYDATA (brief 77): ordinarie pris, finns bara när erbjudandet är nedsatt.
   *  Ersätts av riktig erbjudandedata i Fas 0.5. */
  originalPrice?: number;
  /** DUMMYDATA (brief 77): skickgrad A–F, bara begagnat. Ersätts i Fas 0.5. */
  conditionGrade?: OfferConditionGrade;
  /** Geografi och frakt, som text. */
  shipping: string;
  /** Länk ut, bara i seedens dummydata (data/offers.ts). Appen öppnar den inte. */
  url?: string;
  /** Erbjudandet kommer från en inläst produktfil (brief 94): köp går till butiken. */
  external?: boolean;
  /** Erbjudandets id i databasen (inlästa): klicket går via Edge Function go (brief 103). */
  offerId?: string;
}

/** Område: kategori eller stil med kurerat innehåll (t.ex. Hemmakontor). */
export interface Area {
  id: string;
  kind: 'area';
  name: string;
  description: string;
  filter: AreaFilter;
  defaultFollowed?: boolean;
}

/** Ett områdes urval: alla villkor som anges måste gälla. */
export interface AreaFilter {
  category?: ProductCategory;
  styles?: ProductStyle[];
  types?: FurnitureType[];
}

/**
 * Färdig sökning (brief 53, data/ideas.ts): samma form som områdets urval,
 * plus nyheter, maxpris (lägsta pris i kortformatet) och material (delsträng).
 */
export interface IdeaFilter extends AreaFilter {
  newOnly?: boolean;
  maxPrice?: number;
  material?: string;
}

/** Något som kan följas. Bara data i Fas 0-steget, logiken byggs senare. */
export type FollowTarget = { kind: 'retailer' | 'collection' | 'area' | 'person'; id: string };

/** Användarens egen samling (brief 32), lagras lokalt (AsyncStorage) i Fas 0.
 *  Kurator `{ kind: 'user', id: 'me' }` ("Av dig"). En delmängd av "Alla sparade". */
export interface UserCollection {
  id: string;
  /** Samling eller Önskelista (brief 75). Saknas i äldre lagrad data → 'collection'. Kan inte ändras. */
  kind: 'collection' | 'wishlist';
  name: string;
  /** Önskelistor är alltid 'private'. */
  visibility: 'private' | 'public';
  productIds: string[];
  /** ISO-tid. */
  createdAt: string;
  /** Önskemål per produkt (önskelistor, brief 137, §11b), nyckel = produktens slug.
   *  Saknas för produkter utan önskemål. */
  wishes?: Record<string, Wish>;
  /** Dold av Kroona (brief 145): bara ägaren ser listan tills admin visar den igen. */
  hiddenByKroona?: boolean;
}

/** Ägarens önskemål på en rad i en önskelista (brief 137, §11b). */
export interface Wish {
  /** Vald variant (storlek), eller null = valfri. */
  variantId: string | null;
  /** Storleken på den valda varianten, för visning. */
  size: string | null;
  /** Antal, 1–10. */
  quantity: number;
  /** Anteckning, högst 140 tecken. */
  note: string | null;
}

/** En person man kan följa (brief 37). Fas 0: dummydata, inga konton. */
export interface Person {
  id: string;
  kind: 'person';
  name: string;
  /** Utan @. */
  handle: string;
  bio: string;
  /** Initial(er) som avatar tills riktiga bilder finns (används inte av personavataren sedan brief 123). */
  initial: string;
  /** Användarens id (profiles.id): avatarens färg väljs ur det (brief 123). */
  userId?: string;
  /** Egen bild (profiles.avatar_url). */
  avatarUrl?: string;
  /** Omslagsbild (profiles.cover_url, brief 143). Utan den: den kompakta toppen. */
  coverUrl?: string;
  /** Sociala kanaler (profiles.social, brief 143), giltiga och i profilens ordning. */
  social?: { service: 'instagram' | 'tiktok' | 'pinterest' | 'youtube'; username: string }[];
  /** Antal följare (dummy). */
  followers: number;
  /** Påhittad demoperson (har slug, brief 144a): bara de visas i Hems hyllor. */
  featured?: boolean;
}

/** Urvalet i en samling (brief 29): varumärke, stil eller utvalda produkter. */
export type CollectionFilter =
  | { type: 'brand'; value: string }
  | { type: 'style'; value: ProductStyle }
  /** Utvalda produkter (varumärkens kollektioner, brief 29). */
  | { type: 'products'; ids: string[] };

/** Vem som kuraterat samlingen (brief 29): Kroona (teman), ett varumärke
 *  (kollektioner) eller en användare. */
export type CollectionCurator = { kind: 'kroona' | 'retailer' | 'user'; id?: string };

/** Kuraterad samling (Kroonas, företagens och personernas). */
export interface Collection {
  id: string;
  /** Följbar (brief 12): kind + id. */
  kind: 'collection';
  /** Förvald följd i demot (bara data, logiken byggs senare). */
  defaultFollowed?: boolean;
  /** DUMMY (brief 74): antal följare exklusive användaren. Riktig räkning är Fas 1+. */
  followers: number;
  name: string;
  tag: string;
  imageUrl: string;
  filter: CollectionFilter;
  curator: CollectionCurator;
  /** Logotyp som ersätter titeln på kortet (adress till en SVG, brief 87). */
  logoUrl?: string;
  /** Bara en användares samling (brief 145): databasens id och ägarens id, för Rapportera. */
  dbId?: string;
  ownerUserId?: string;
}
