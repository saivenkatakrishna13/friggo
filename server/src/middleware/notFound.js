import ApiError from '../utils/ApiError.js';

/**
 * Handle requests to unknown routes with a JSON 404 response.
 */
export function notFound(req, _res, next) {
  next(new ApiError(404, 'Resource not found'));
}

export default notFound;
