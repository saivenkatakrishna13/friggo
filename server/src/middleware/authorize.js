import ApiError from '../utils/ApiError.js';
import { USER_ROLE_VALUES } from '../constants/user.constants.js';

const AUTHENTICATION_REQUIRED_MESSAGE = 'Authentication required';
const FORBIDDEN_MESSAGE = 'You do not have permission to access this resource';

/**
 * Create role-based authorization middleware.
 *
 * Usage: authorize('admin') or authorize('admin', 'engineer').
 * Access is denied by default when no supported role is supplied or when the
 * authenticated user's database role is not in the permitted list.
 */
export function authorize(...allowedRoles) {
  const permittedRoles = allowedRoles.filter((role) => USER_ROLE_VALUES.includes(role));

  return function authorizeRoles(req, _res, next) {
    if (!req.user || typeof req.user.role !== 'string') {
      next(new ApiError(401, AUTHENTICATION_REQUIRED_MESSAGE));
      return;
    }

    if (permittedRoles.length === 0 || !permittedRoles.includes(req.user.role)) {
      next(new ApiError(403, FORBIDDEN_MESSAGE));
      return;
    }

    next();
  };
}

export default authorize;
