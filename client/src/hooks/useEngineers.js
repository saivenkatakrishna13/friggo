import { useQuery } from '@tanstack/react-query';
import { fetchEngineers } from '@/api/users';

export const ENGINEERS_QUERY_KEY = ['engineers'];

export function useEngineers({ search = '', enabled = true } = {}) {
  const trimmedSearch = typeof search === 'string' ? search.trim() : '';
  return useQuery({
    queryKey: trimmedSearch ? ['engineers', 'search', trimmedSearch] : ENGINEERS_QUERY_KEY,
    queryFn: ({ signal }) => fetchEngineers({ search: trimmedSearch, signal }),
    staleTime: 60_000,
    enabled,
  });
}
