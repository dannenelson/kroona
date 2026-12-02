// Hooks för katalogdata (brief 87), med TanStack Query. Skärmar och komponenter
// använder bara dessa; frågorna ligger i lib/db/queries.ts.
// staleTime 5 minuter: flikbyten och tillbaka-navigering hämtar inte om.
// Pull-to-refresh och omstart hämtar på nytt.
import { keepPreviousData, QueryClient, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { Area, CatalogProduct, Collection, Offer, Person, Retailer } from '../../types/catalog';
import { USED_CATEGORY } from '../../data/usedCategory';
import { productImageUrl } from './logos';
import type { Product } from '../../types/product';
import {
  fetchAreas,
  fetchCategory,
  fetchCategoryCards,
  fetchCollections,
  fetchPeople,
  fetchProducts,
  fetchRetailers,
  fetchSvg,
  type ProductQuery,
  type ProductSet,
} from './queries';

export const STALE_TIME = 5 * 60 * 1000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: STALE_TIME,
      gcTime: 30 * 60 * 1000,
      retry: 1,
    },
  },
});

export const queryKeys = {
  products: (q: ProductQuery) => ['products', q] as const,
  retailers: ['retailers'] as const,
  collections: ['collections'] as const,
  areas: ['areas'] as const,
  people: ['people'] as const,
  categoryCards: ['categoryCards'] as const,
  category: (slug: string) => ['category', slug] as const,
  svg: (url: string) => ['svg', url] as const,
};

/** Produktlista filtrerad i frågan. `enabled: false` väntar (t.ex. tills urvalet är känt). */
export function useProducts(query: ProductQuery = {}, enabled = true) {
  return useQuery({ queryKey: queryKeys.products(query), queryFn: () => fetchProducts(query), enabled });
}

/**
 * En produkt med erbjudanden. Finns produkten redan i en cachad lista (t.ex.
 * kortet man tryckte på) visas den direkt medan den egna frågan hämtas, så att
 * Produktdetalj inte blinkar och zoomen från kortet landar som förut.
 */
export function useProduct(slug: string | undefined) {
  const client = useQueryClient();
  return useQuery({
    queryKey: queryKeys.products({ slugs: [slug ?? ''] }),
    queryFn: () => fetchProducts({ slugs: [slug!] }),
    enabled: !!slug,
    placeholderData: (): ProductSet | undefined => {
      for (const [, set] of client.getQueriesData<ProductSet>({ queryKey: ['products'] })) {
        const product = set?.products.find((p) => p.id === slug);
        if (set && product) {
          return {
            products: [product],
            catalog: set.catalog.filter((p) => p.id === slug),
            offers: set.offers.filter((o) => o.productId === slug),
          };
        }
      }
      return undefined;
    },
  });
}

/**
 * Produkter för en lista slugs från lokal användardata (sparat, egna samlingar),
 * i listans ordning. Slugs som inte längre finns hoppas över tyst. Föregående
 * resultat visas medan en ändrad lista hämtas, så att inget blinkar.
 */
export function useProductsBySlugs(slugs: readonly string[]) {
  const key = useMemo(() => [...new Set(slugs)].sort(), [slugs]);
  const query = useQuery({
    queryKey: queryKeys.products({ slugs: key }),
    queryFn: () => fetchProducts({ slugs: key }),
    enabled: key.length > 0,
    placeholderData: keepPreviousData,
  });
  const products = useMemo(() => {
    if (key.length === 0) return [];
    const bySlug = new Map((query.data?.products ?? []).map((p) => [p.id, p]));
    return slugs.flatMap((s) => bySlug.get(s) ?? []);
  }, [key.length, query.data, slugs]);
  return { ...query, products, offers: query.data?.offers ?? [] };
}

export function useRetailers() {
  return useQuery({ queryKey: queryKeys.retailers, queryFn: fetchRetailers });
}

export function useCollections() {
  return useQuery({ queryKey: queryKeys.collections, queryFn: fetchCollections });
}

export function useAreas() {
  return useQuery({ queryKey: queryKeys.areas, queryFn: fetchAreas });
}

export function usePeople() {
  return useQuery({ queryKey: queryKeys.people, queryFn: fetchPeople });
}

export function useCategoryCards() {
  return useQuery({ queryKey: queryKeys.categoryCards, queryFn: fetchCategoryCards });
}

/**
 * Kategorikorten på Hitta och Alla kategorier: rotkategorierna från databasen
 * och sist Begagnat (ingen kategori i databasen, data/usedCategory.ts).
 */
export function useCategoryCardList() {
  const query = useCategoryCards();
  const products = useProducts({}).data?.products;
  const data = useMemo(() => {
    if (!query.data) return undefined;
    const image =
      products?.find((p) => p.id === USED_CATEGORY.imageProductSlug)?.imageUrl ??
      productImageUrl(USED_CATEGORY.imageProductSlug);
    return [...query.data, { id: USED_CATEGORY.id, name: USED_CATEGORY.name, image }];
  }, [query.data, products]);
  return { ...query, data };
}

/** En kategori på valfri nivå (brief 94). */
export function useCategory(slug: string | undefined, enabled = true) {
  return useQuery({ queryKey: queryKeys.category(slug ?? ''), queryFn: () => fetchCategory(slug!), enabled: !!slug && enabled });
}

/** SVG-text för en logotyp; cachas som övriga frågor. */
export function useSvg(url: string | undefined) {
  return useQuery({ queryKey: queryKeys.svg(url ?? ''), queryFn: () => fetchSvg(url!), enabled: !!url });
}

/**
 * Hela katalogen på en gång, för det som söker över allt: dialogens
 * systemprompt, sökningen, Följer-flödet och Hems personliga hyllor.
 * TODO Fas 1: paginering och sökning i databasen.
 */
export type Catalog = {
  catalog: CatalogProduct[];
  products: Product[];
  offers: Offer[];
  retailers: Retailer[];
  /** Kroonas samlingar och varumärkenas regelsamlingar. */
  collections: Collection[];
  retailerCollections: Collection[];
  peopleCollections: Collection[];
  allCollections: Collection[];
  areas: Area[];
  people: Person[];
};

export function useCatalog() {
  return useQueries({
    queries: [
      { queryKey: queryKeys.products({}), queryFn: () => fetchProducts({}) },
      { queryKey: queryKeys.retailers, queryFn: fetchRetailers },
      { queryKey: queryKeys.collections, queryFn: fetchCollections },
      { queryKey: queryKeys.areas, queryFn: fetchAreas },
      { queryKey: queryKeys.people, queryFn: fetchPeople },
    ],
    combine: (results) => {
      const [products, retailers, collections, areas, people] = results;
      const data: Catalog | undefined =
        products.data && retailers.data && collections.data && areas.data && people.data
          ? {
              ...products.data,
              retailers: retailers.data,
              collections: collections.data.collections,
              retailerCollections: collections.data.retailerCollections,
              peopleCollections: collections.data.peopleCollections,
              allCollections: collections.data.all,
              areas: areas.data,
              people: people.data,
            }
          : undefined;
      return {
        data,
        isLoading: results.some((r) => r.isLoading),
        isError: results.some((r) => r.isError),
        refetch: () => Promise.all(results.map((r) => r.refetch())),
      };
    },
  });
}
