// Det man följer per typ (brief 127), med katalogdatan som raderna behöver.
// `data` är undefined tills allt är hämtat.
import { useMemo } from 'react';
import { useFollowedCollections } from '../context/FollowedCollectionsContext';
import { useFollowedPeople } from '../context/FollowedPeopleContext';
import { useAreas, useCollections, usePeople, useRetailers } from '../lib/db/hooks';
import { useBrands } from '../lib/db/brands';
import { groupFollows } from '../lib/following';

export function useFollowing() {
  const { followedCollectionIds } = useFollowedCollections();
  const { followedPeopleIds } = useFollowedPeople();
  const retailersQuery = useRetailers();
  const collectionsQuery = useCollections();
  const areasQuery = useAreas();
  const peopleQuery = usePeople();
  // Varumärken utan ägare (brief 112) följs med sin slug.
  const brandsQuery = useBrands();
  const queries = [retailersQuery, collectionsQuery, areasQuery, peopleQuery, brandsQuery];

  const retailers = retailersQuery.data;
  const collections = collectionsQuery.data;
  const areas = areasQuery.data;
  const people = peopleQuery.data;
  const brands = brandsQuery.data;
  const data = useMemo(() => {
    if (!retailers || !collections || !areas || !people || !brands) return undefined;
    return {
      byType: groupFollows(followedCollectionIds, followedPeopleIds, {
        retailers,
        collections: collections.all,
        areas,
        people,
        brands,
      }),
      retailers,
      people,
      retailerCollections: collections.retailerCollections,
    };
  }, [followedCollectionIds, followedPeopleIds, retailers, collections, areas, people, brands]);

  return {
    data,
    isError: !data && queries.some((q) => q.isError),
    refetch: () => queries.filter((q) => q.isError).forEach((q) => void q.refetch()),
  };
}

export type Following = NonNullable<ReturnType<typeof useFollowing>['data']>;
