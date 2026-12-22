import { Router } from 'express';
import { login, register, getCurrentUser } from '../controllers/auth.controller.js';
import { loginRateLimiter, registrationRateLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/authenticate.js';
import { loginSchema, registerSchema } from '../validators/auth.validators.js';

/**
 * Create the authentication router. Rate limiters can be supplied for testing,
 * while production uses the shared configured limiter instances.
 */
export function createAuthRouter({
  registrationLimiter = registrationRateLimiter,
  loginLimiter = loginRateLimiter,
} = {}) {
  const router = Router();

  /**
   * POST /api/v1/auth/register
   * Public account registration. Rate limiting runs before validation.
   */
  router.post('/register', registrationLimiter, validate({ body: registerSchema }), register);

  /**
   * POST /api/v1/auth/login
   * Public login. Rate limiting runs before validation.
   */
  router.post('/login', loginLimiter, validate({ body: loginSchema }), login);

  /**
   * GET /api/v1/auth/me
   * Protected profile lookup for the authenticated user.
   */
  router.get('/me', authenticate, getCurrentUser);

  return router;
}

export default createAuthRouter();
