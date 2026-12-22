import { loginUser, registerUser } from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse } from '../utils/ApiResponse.js';

const REGISTRATION_STATUS = 201;

/**
 * POST /api/v1/auth/register
 * Create a public engineer account and return a safe user with an access token.
 */
export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.validated.body;
  const { user, accessToken } = await registerUser({ name, email, password });

  return successResponse(res, {
    statusCode: REGISTRATION_STATUS,
    message: 'Account created successfully',
    data: { user, accessToken },
  });
});

/**
 * POST /api/v1/auth/login
 * Authenticate an account and return a safe user with an access token.
 */
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validated.body;
  const { user, accessToken } = await loginUser({ email, password });

  return successResponse(res, {
    message: 'Login successful',
    data: { user, accessToken },
  });
});

/**
 * GET /api/v1/auth/me
 * Return the safe profile of the authenticated user. No new token is issued.
 */
export const getCurrentUser = asyncHandler(async (req, res) => {
  return successResponse(res, {
    message: 'User profile retrieved successfully',
    data: { user: req.user },
  });
});

export default {
  register,
  login,
  getCurrentUser,
};
