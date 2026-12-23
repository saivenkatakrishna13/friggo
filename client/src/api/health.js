import apiClient from '@/api/axios';

/**
 * Fetch live API and database health from GET /health.
 */
export async function fetchHealth() {
  const response = await apiClient.get('/health');
  return response.data;
}

/**
 * Wake a hosted API that may be sleeping. Called while the visitor reads the
 * sign-in form. Fire and forget: the result is not used and errors are ignored.
 */
export function warmUpApi() {
  return apiClient.get('/health').catch(() => null);
}
