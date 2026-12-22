import apiClient from '@/api/axios';

/**
 * Fetch live API and database health from GET /health.
 */
export async function fetchHealth() {
  const response = await apiClient.get('/health');
  return response.data;
}
