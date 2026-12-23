import apiClient from '@/api/axios';

/**
 * POST /auth/login returns { user, accessToken } inside the standard envelope.
 */
export async function loginRequest(credentials) {
  const response = await apiClient.post('/auth/login', credentials);
  return response.data?.data;
}

/**
 * POST /auth/register creates an engineer account and returns the same session
 * shape as login. The client never sends a role field.
 */
export async function registerRequest({ name, email, password }) {
  const response = await apiClient.post('/auth/register', { name, email, password });
  return response.data?.data;
}

/**
 * GET /auth/me validates a restored session and returns the safe user profile.
 */
export async function fetchCurrentUser({ signal } = {}) {
  const response = await apiClient.get('/auth/me', { signal });
  return response.data?.data?.user;
}
