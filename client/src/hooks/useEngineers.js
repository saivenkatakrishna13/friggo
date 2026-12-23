import { useQuery } from '@tanstack/react-query';
import { fetchEngineers } from '@/api/users';

export const ENGINEERS_QUERY_KEY = ['engineers'];

export function useEngineers() {
  return useQuery({
    queryKey: ENGINEERS_QUERY_KEY,
    queryFn: ({ signal }) => fetchEngineers({ signal }),
    staleTime: 60_000,
  });
}
