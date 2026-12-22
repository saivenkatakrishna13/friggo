import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import { toUserResponse } from '../utils/userResponse.js';
import { verifyAccessToken } from '../utils/token.js';

const BEARER_HEADER_PATTERN = /^Bearer ([^\s]+)$/i;
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

const AUTHENTICATION_REQUIRED_MESSAGE = 'Authentication required';
const INVALID_TOKEN_MESSAGE = 'Invalid or expired authentication token';

/**
 * Authenticate a request with a Bearer access token.
 *
 * The token is verified, its subject must be a valid MongoDB ObjectId, and
 * the user is loaded from the database on each request. Role and active
 * status always come from the database, never from the client or the token.
 * Unexpected database and configuration errors are forwarded unchanged so the
 * central error handler can return a server error.
 */
export async function authenticate(req, _res, next) {
  try {
    const authorizationHeader = req.headers.authorization;

    if (typeof authorizationHeader !== 'string' || authorizationHeader.trim().length === 0) {
      throw new ApiError(401, AUTHENTICATION_REQUIRED_MESSAGE);
    }

    const headerMatch = BEARER_HEADER_PATTERN.exec(authorizationHeader.trim());

    if (!headerMatch) {
      throw new ApiError(401, AUTHENTICATION_REQUIRED_MESSAGE);
    }

    const payload = verifyAccessToken(headerMatch[1]);

    if (typeof payload.sub !== 'string' || !OBJECT_ID_PATTERN.test(payload.sub)) {
      throw new ApiError(401, INVALID_TOKEN_MESSAGE);
    }

    // passwordHash uses select: false and is not selected here.
    const user = await User.findById(payload.sub);

    if (!user || user.isActive !== true) {
      throw new ApiError(401, INVALID_TOKEN_MESSAGE);
    }

    req.user = toUserResponse(user);
    next();
  } catch (error) {
    next(error);
  }
}

export default authenticate;
