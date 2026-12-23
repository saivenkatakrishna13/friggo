import axios from 'axios';
import { clearAuthToken, getAuthToken } from '@/lib/authToken';
import { clearPrivateQueryCache } from '@/lib/queryCache';

const REQUEST_TIMEOUT_MS = 10000;
// A hosted free API can need more than 10 seconds to wake after inactivity.
// Sign-in and registration wait longer so the first visitor is not locked out.
const AUTH_REQUEST_TIMEOUT_MS = 65_000;

const DEFAULT_ERROR_MESSAGE = 'The request failed. Please try again.';

const STATUS_MESSAGES = {
  400: 'The request was not valid.',
  401: 'You are not authorized to perform this action.',
  403: 'You do not have permission to perform this action.',
  404: 'The requested resource was not found.',
  429: 'Too many attempts. Please try again later.',
  500: 'The server encountered an unexpected error.',
  503: 'The server is temporarily unavailable.',
};

const AUTH_ATTEMPT_PATTERN = /(^|\/)auth\/(login|register)(\?|$)/;

/**
 * Error with useful details for the UI.
 * `status` is null when the API did not respond.
 */
export class ApiClientError extends Error {
  constructor({
    message,
    status = null,
    code = null,
    details = [],
    isNetworkError = false,
    cause,
  }) {
    super(message, { cause });
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.isNetworkError = isNetworkError;
  }
}

/**
 * Convert an Axios error into an ApiClientError.
 * Keeps the server message and status when they exist.
 */
export function normalizeApiError(error) {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (error?.response) {
    const { status, data } = error.response;
    const message =
      data?.message || STATUS_MESSAGES[status] || `${DEFAULT_ERROR_MESSAGE} (HTTP ${status})`;

    return new ApiClientError({
      message,
      status,
      code: error.code ?? null,
      details: Array.isArray(data?.errors) ? data.errors : [],
      cause: error,
    });
  }

  if (error?.code === 'ECONNABORTED') {
    return new ApiClientError({
      message: 'The request timed out. The server did not respond in time.',
      code: error.code,
      isNetworkError: true,
      cause: error,
    });
  }

  if (error?.request) {
    return new ApiClientError({
      message: 'Cannot reach the IncidentFlow API. Check that the backend server is running.',
      code: error.code ?? null,
      isNetworkError: true,
      cause: error,
    });
  }

  return new ApiClientError({
    message: error?.message || DEFAULT_ERROR_MESSAGE,
    cause: error,
  });
}

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

function isConfiguredBackendRequest(config) {
  try {
    const origin = window.location.origin;
    const backend = new URL(apiClient.defaults.baseURL || '/', origin);
    return new URL(apiClient.getUri(config), origin).origin === backend.origin;
  } catch {
    return false;
  }
}

function isAuthAttempt(config) {
  return AUTH_ATTEMPT_PATTERN.test(typeof config?.url === 'string' ? config.url : '');
}

// A delayed response for a previous login must not sign out a newer session.
function belongsToCurrentSession(config) {
  const token = getAuthToken();
  return Boolean(token) && config?.headers?.get?.('Authorization') === 'Bearer ' + token;
}

let unauthorizedHandler = null;

/**
 * Register the auth layer callback that runs after authenticated 401s.
 */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
  return () => {
    if (unauthorizedHandler === handler) {
      unauthorizedHandler = null;
    }
  };
}

apiClient.interceptors.request.use((config) => {
  if (isAuthAttempt(config)) {
    config.timeout = AUTH_REQUEST_TIMEOUT_MS;
  }

  const token = getAuthToken();

  if (token && isConfiguredBackendRequest(config) && !isAuthAttempt(config)) {
    if (typeof config.headers?.set === 'function') {
      config.headers.set('Authorization', `Bearer ${token}`);
    } else {
      config.headers = { ...config.headers, Authorization: `Bearer ${token}` };
    }
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
      return Promise.reject(error);
    }

    const normalized = normalizeApiError(error);
    const config = error?.config;

    if (normalized.status === 401 && belongsToCurrentSession(config) && !isAuthAttempt(config)) {
      clearAuthToken();
      clearPrivateQueryCache();
      if (typeof unauthorizedHandler === 'function') {
        unauthorizedHandler();
      }
    }

    return Promise.reject(normalized);
  }
);

export default apiClient;
