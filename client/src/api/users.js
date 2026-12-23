import apiClient from '@/api/axios';

/**
 * GET /users/engineers returns active engineers for assignment options.
 */
export async function fetchEngineers({ signal } = {}) {
  const response = await apiClient.get('/users/engineers', { signal });
  return response.data?.data?.engineers ?? [];
}
