import { useQuery } from '@tanstack/react-query';
import { fetchHealth } from '@/api/health';

export const HEALTH_QUERY_KEY = ['health'];

export function useHealthStatus({ monitor = false } = {}) {
  return useQuery({
    queryKey: HEALTH_QUERY_KEY,
    queryFn: fetchHealth,
    staleTime: 15_000,
    refetchInterval: monitor ? 60_000 : false,
    refetchOnWindowFocus: monitor,
  });
}
