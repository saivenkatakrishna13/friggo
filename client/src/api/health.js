import apiClient from '@/api/axios';

// A free hosted API can need more than 10 seconds to wake after inactivity.
// Health checks are safe to wait for, so they use the same longer window as
// sign-in and registration instead of reporting the API as unavailable.
export const HEALTH_REQUEST_TIMEOUT_MS = 65_000;

/**
 * Fetch live API and database health from GET /health.
 */
export async function fetchHealth() {
  const response = await apiClient.get('/health', { timeout: HEALTH_REQUEST_TIMEOUT_MS });
  return response.data;
}

/**
 * Wake a hosted API that may be sleeping. Called while the visitor reads the
 * sign-in form. Fire and forget: the result is not used and errors are ignored.
 */
export function warmUpApi() {
  return apiClient.get('/health', { timeout: HEALTH_REQUEST_TIMEOUT_MS }).catch(() => null);
}
