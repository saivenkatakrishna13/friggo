import config from '../config/env.js';
import ApiError from '../utils/ApiError.js';

const INTERNAL_ERROR_MESSAGE = 'Internal server error';
const INVALID_JSON_MESSAGE = 'Invalid JSON payload';
const PAYLOAD_TOO_LARGE_MESSAGE = 'Request payload is too large';

const MAX_ERROR_NAME_LENGTH = 64;
const MAX_METHOD_LENGTH = 16;
const MAX_PATH_LENGTH = 200;
const SAFE_NAME_PATTERN = /[^A-Za-z0-9_.-]/g;
const SAFE_METHOD_PATTERN = /[^A-Za-z]/g;

/**
 * Convert known error types into an ApiError.
 * Unexpected errors become a generic 500 error.
 */
function resolveError(error) {
  if (error instanceof ApiError) {
    return error;
  }

  // Body parser errors: malformed JSON or oversized payload.
  if (error?.type === 'entity.parse.failed') {
    return new ApiError(400, INVALID_JSON_MESSAGE);
  }

  if (error?.type === 'entity.too.large') {
    return new ApiError(413, PAYLOAD_TOO_LARGE_MESSAGE);
  }

  return new ApiError(500, INTERNAL_ERROR_MESSAGE);
}

/**
 * Return only the request path. Query parameters are removed because they can
 * contain sensitive values.
 */
function getSafeRequestPath(req) {
  const rawUrl = typeof req?.originalUrl === 'string' ? req.originalUrl : '';
  const pathOnly = rawUrl.split('?')[0] || '/';
  return pathOnly.slice(0, MAX_PATH_LENGTH);
}

function getSafeErrorName(error) {
  const rawName = typeof error?.name === 'string' ? error.name : 'Error';
  const safeName = rawName.replace(SAFE_NAME_PATTERN, '').slice(0, MAX_ERROR_NAME_LENGTH);
  return safeName || 'Error';
}

function getSafeRequestMethod(req) {
  const rawMethod = typeof req?.method === 'string' ? req.method : '';
  const safeMethod = rawMethod.replace(SAFE_METHOD_PATTERN, '').slice(0, MAX_METHOD_LENGTH);
  return safeMethod.toUpperCase() || 'UNKNOWN';
}

/**
 * Write one sanitized log line with the error name, HTTP status code, request
 * method and request path. Request bodies, headers, authorization values,
 * cookies, query parameters and raw error messages are never logged.
 */
function logSanitizedError(error, resolvedError, req) {
  const entry = {
    name: getSafeErrorName(error),
    statusCode: resolvedError.statusCode,
    method: getSafeRequestMethod(req),
    path: getSafeRequestPath(req),
  };

  const line = `[error] ${JSON.stringify(entry)}`;

  if (resolvedError.statusCode >= 500) {
    console.error(line);
  } else {
    console.warn(line);
  }
}

/**
 * Central error handler. Returns a standard error body:
 * { success: false, message, errors }.
 * Stack traces and internal details are hidden in production.
 */
export function errorHandler(error, req, res, _next) {
  const resolvedError = resolveError(error);
  const isProduction = config.isProduction;

  logSanitizedError(error, resolvedError, req);

  const message =
    resolvedError.statusCode >= 500 && isProduction
      ? INTERNAL_ERROR_MESSAGE
      : resolvedError.message;

  const errors = isProduction && resolvedError.statusCode >= 500 ? [] : resolvedError.errors;

  return res.status(resolvedError.statusCode).json({
    success: false,
    message,
    errors,
  });
}

export default errorHandler;
