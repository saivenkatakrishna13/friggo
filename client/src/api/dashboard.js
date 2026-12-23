import apiClient from '@/api/axios';

/**
 * GET /dashboard/stats returns team incident statistics.
 */
export async function fetchDashboardStats({ signal } = {}) {
  const response = await apiClient.get('/dashboard/stats', { signal });
  return response.data?.data;
}
