import { rateLimit } from 'express-rate-limit';
import ApiError from '../utils/ApiError.js';

const MINUTE_IN_MS = 60 * 1000;

const RATE_LIMIT_CONFIG = Object.freeze({
  login: Object.freeze({
    windowMs: 15 * MINUTE_IN_MS,
    limit: 10,
    message: 'Too many login attempts. Please try again later.',
  }),
  registration: Object.freeze({
    windowMs: 60 * MINUTE_IN_MS,
    limit: 5,
    message: 'Too many registration attempts. Please try again later.',
  }),
});

/**
 * Create a rate limiter with standard draft-8 headers, no legacy headers and
 * a JSON error response through the central error handler.
 *
 * The default MemoryStore keeps counters in this Node.js process. Multiple
 * instances or serverless replicas do not share counters, and counters reset
 * on restart. Use a shared store, such as Redis, for multi-instance deployments.
 * The default IP key generator is used; Express trust proxy is not enabled here.
 */
function createRateLimiter({ windowMs, limit, message, ...overrides }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, message)),
    ...overrides,
  });
}

export function createLoginRateLimiter(overrides = {}) {
  return createRateLimiter({ ...RATE_LIMIT_CONFIG.login, ...overrides });
}

export function createRegistrationRateLimiter(overrides = {}) {
  return createRateLimiter({ ...RATE_LIMIT_CONFIG.registration, ...overrides });
}

export const loginRateLimiter = createLoginRateLimiter();
export const registrationRateLimiter = createRegistrationRateLimiter();
