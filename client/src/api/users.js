import apiClient from '@/api/axios';

/**
 * GET /users/engineers returns active engineers for assignment options.
 * Optional search filters on the server.
 */
export async function fetchEngineers({ search, signal } = {}) {
  const params = {};
  if (typeof search === 'string' && search.trim().length > 0) {
    params.search = search.trim();
  }
  const response = await apiClient.get('/users/engineers', { params, signal });
  return response.data?.data?.engineers ?? [];
}
