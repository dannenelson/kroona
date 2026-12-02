// Hooks för användardatan (brief 88), som kontexterna bygger på.
//
// Läsning: TanStack Query, först när sessionen finns och importen från
// AsyncStorage är klar (eller har misslyckats; då visas databasens läge och
// importen försöks igen vid nästa start eller montering).
//
// Skrivning: optimistisk uppdatering av cachen direkt, sedan Supabase. Vid fel
// rullas just den ändringen tillbaka (inte hela cachen, så att andra samtidiga
// ändringar står kvar) och snackbaren visas. Alla ändringar körs i tur och
// ordning (samma scope), så att t.ex. "skapa lista" hinner klart före "lägg
// till produkt i listan". networkMode 'always': utan nät misslyckas ändringen
// direkt och rullas tillbaka i stället för att vänta.
import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { currentUserId, useSession } from '../session';
import { importLocalData } from './importLocal';
import { reportUserDataError } from './userData';

export const userKeys = {
  all: (userId: string | null) => ['user', userId] as const,
  saved: (userId: string | null) => ['user', userId, 'saved'] as const,
  collections: (userId: string | null) => ['user', userId, 'collections'] as const,
  follows: (userId: string | null) => ['user', userId, 'follows'] as const,
  profile: (userId: string | null) => ['user', userId, 'profile'] as const,
};

const MUTATION_SCOPE = { id: 'userData' };

/**
 * Användar-id när användardatan kan läsas: sessionen finns och importen är
 * gjord (eller misslyckades). Null innan dess.
 */
export function useUserDataUserId(): string | null {
  const { userId, ready } = useSession();
  const queryClient = useQueryClient();
  const imported = useQuery({
    queryKey: ['importLocal', userId],
    queryFn: async () => {
      await importLocalData(userId!);
      // Det importerade ska synas: läs om användardatan.
      await queryClient.invalidateQueries({ queryKey: userKeys.all(userId) });
      return true;
    },
    enabled: ready && !!userId,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 2,
  });
  return ready && (imported.isSuccess || imported.isError) ? userId : null;
}

/** En del av användardatan. `fallback` tills den finns. */
export function useUserQuery<T>(
  key: (userId: string | null) => QueryKey,
  fetch: (userId: string) => Promise<T>,
  fallback: T,
): { data: T; userId: string | null } {
  const userId = useUserDataUserId();
  const query = useQuery({ queryKey: key(userId), queryFn: () => fetch(userId!), enabled: !!userId });
  return { data: query.data ?? fallback, userId };
}

/**
 * En ändring med optimistisk uppdatering. `apply` gör ändringen i cachen,
 * `revert` tar bort just den ändringen igen om Supabase svarar med fel.
 */
export function useUserMutation<T, V>(
  key: (userId: string | null) => QueryKey,
  _userId: string | null,
  fallback: T,
  options: {
    run: (userId: string, vars: V) => Promise<void>;
    apply: (data: T, vars: V) => T;
    revert: (data: T, vars: V) => T;
  },
) {
  const queryClient = useQueryClient();
  // Kontot läses från sessionen när ändringen görs, inte från renderingen:
  // efter en inloggning (brief 91: "logga in och följ") kan kontot ha bytts
  // innan komponenten hunnit rendera om.
  type Call = { vars: V; userId: string | null };
  // Fast nyckel per sort (saved, collections, follows), oavsett konto.
  const mutationKey = ['userData', ...key(null).slice(2)];
  const mutation = useMutation({
    mutationKey,
    scope: MUTATION_SCOPE,
    networkMode: 'always',
    mutationFn: async ({ vars, userId }: Call) => {
      if (!userId) throw new Error('Ingen session ännu');
      await options.run(userId, vars);
    },
    onError: (error, { vars, userId }) => {
      queryClient.setQueryData<T>(key(userId), (old) => options.revert(old ?? fallback, vars));
      reportUserDataError(error);
    },
    onSettled: (_data, _error, { userId }) => {
      // Läs om när den sista pågående ändringen är klar (annars kan en
      // halvfärdig läsning skriva över optimistiska ändringar).
      if (queryClient.isMutating({ mutationKey }) <= 1) {
        void queryClient.invalidateQueries({ queryKey: key(userId) });
      }
    },
  });
  // Den optimistiska ändringen görs synkront, före mutationen: nästa åtgärd i
  // samma tryck (t.ex. lägga en produkt i listan som just skapades) ser den direkt.
  // En pågående läsning avbryts utan att återställa (revert: false), så att den
  // inte skriver över ändringen.
  return (vars: V) => {
    const userId = currentUserId();
    const queryKey = key(userId);
    void queryClient.cancelQueries({ queryKey }, { revert: false });
    queryClient.setQueryData<T>(queryKey, (old) => options.apply(old ?? fallback, vars));
    mutation.mutate({ vars, userId });
  };
}
