export function isOfflineError(error) {
  return Boolean(error?.isNetworkError || (error && error.status === null && error.code));
}

export function getErrorTitle(error, fallback = 'Something went wrong') {
  if (isOfflineError(error)) {
    return 'Connection problem';
  }

  if (error?.status === 429) {
    return 'Too many attempts';
  }

  if (error?.status === 404) {
    return 'Not found';
  }

  if (typeof error?.status === 'number' && error.status >= 500) {
    return 'Server problem';
  }

  return fallback;
}

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) {
    return fallback;
  }

  if (isOfflineError(error)) {
    return 'Cannot reach the IncidentFlow API. Check your connection. The service may take a minute to start after inactivity.';
  }

  if (typeof error.message === 'string' && error.message.trim().length > 0) {
    return error.message;
  }

  return fallback;
}
