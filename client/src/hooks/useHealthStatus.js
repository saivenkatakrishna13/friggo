import { useQuery } from '@tanstack/react-query';
import { fetchHealth } from '@/api/health';

export const HEALTH_QUERY_KEY = ['health'];

export function useHealthStatus() {
  return useQuery({
    queryKey: HEALTH_QUERY_KEY,
    queryFn: fetchHealth,
  });
}
