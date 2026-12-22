import axios from 'axios';

const REQUEST_TIMEOUT_MS = 10000;

const DEFAULT_ERROR_MESSAGE = 'The request failed. Please try again.';

const STATUS_MESSAGES = {
  400: 'The request was not valid.',
  401: 'You are not authorized to perform this action.',
  403: 'You do not have permission to perform this action.',
  404: 'The requested resource was not found.',
  500: 'The server encountered an unexpected error.',
  503: 'The server is temporarily unavailable.',
};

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

apiClient.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(normalizeApiError(error))
);

export default apiClient;
