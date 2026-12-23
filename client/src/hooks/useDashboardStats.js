import { useQuery } from '@tanstack/react-query';
import { fetchDashboardStats } from '@/api/dashboard';

export const DASHBOARD_QUERY_KEY = ['dashboard', 'stats'];

export function useDashboardStats() {
  return useQuery({
    queryKey: DASHBOARD_QUERY_KEY,
    queryFn: ({ signal }) => fetchDashboardStats({ signal }),
  });
}
