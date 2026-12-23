const TOKEN_STORAGE_KEY = 'incidentflow.token';

let memoryToken = null;

function readStoredToken() {
  try {
    const stored = window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
    return typeof stored === 'string' && stored.length > 0 ? stored : null;
  } catch {
    return null;
  }
}

memoryToken = typeof window === 'undefined' ? null : readStoredToken();

/**
 * Return the bearer token held in memory. Tab refreshes restore it from
 * sessionStorage. Tokens are never written to localStorage or URLs.
 */
export function getAuthToken() {
  return memoryToken;
}

export function setAuthToken(token) {
  if (typeof token !== 'string' || token.length === 0) {
    clearAuthToken();
    return;
  }

  memoryToken = token;

  try {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Keep the token in memory if sessionStorage is unavailable.
  }
}

export function clearAuthToken() {
  memoryToken = null;

  try {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Nothing else to clear when sessionStorage is unavailable.
  }
}
