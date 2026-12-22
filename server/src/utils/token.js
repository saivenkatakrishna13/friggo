import jwt from 'jsonwebtoken';
import { getJwtConfig } from '../config/env.js';
import ApiError from './ApiError.js';

const JWT_ALGORITHM = 'HS256';
const JWT_ISSUER = 'incidentflow-api';
const JWT_AUDIENCE = 'incidentflow-client';
const INVALID_TOKEN_MESSAGE = 'Invalid or expired authentication token';
const INVALID_USER_ID_MESSAGE = 'A valid user identifier is required';

function readJwtConfig() {
  try {
    return getJwtConfig();
  } catch {
    throw new ApiError(500, 'Authentication service is not configured');
  }
}

/**
 * Create a signed access token for a user identifier.
 * The token contains only the standard subject, issuer, audience, issued-at
 * and expiration claims.
 */
export function generateAccessToken(userId) {
  if (typeof userId !== 'string' || userId.trim().length === 0) {
    throw new ApiError(400, INVALID_USER_ID_MESSAGE);
  }

  const { secret, expiresIn } = readJwtConfig();

  try {
    return jwt.sign({}, secret, {
      algorithm: JWT_ALGORITHM,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      subject: userId,
      expiresIn,
    });
  } catch {
    throw new ApiError(500, 'Unable to generate authentication token');
  }
}

/**
 * Verify a signed access token and return its payload.
 * Rejects malformed, expired, wrongly signed and incorrectly scoped tokens.
 */
export function verifyAccessToken(token) {
  if (typeof token !== 'string' || token.trim().length === 0) {
    throw new ApiError(401, INVALID_TOKEN_MESSAGE);
  }

  const { secret } = readJwtConfig();
  let payload;

  try {
    payload = jwt.verify(token, secret, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  } catch {
    throw new ApiError(401, INVALID_TOKEN_MESSAGE);
  }

  const hasValidSubject = typeof payload?.sub === 'string' && payload.sub.trim().length > 0;
  const hasValidExpiration = typeof payload?.exp === 'number';

  if (typeof payload !== 'object' || payload === null || !hasValidSubject || !hasValidExpiration) {
    throw new ApiError(401, INVALID_TOKEN_MESSAGE);
  }

  return payload;
}
