import { Types } from 'mongoose';
import User from '../models/User.js';
import { DEFAULT_USER_ROLE } from '../constants/user.constants.js';
import { getJwtConfig } from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import { comparePassword, hashPassword } from '../utils/password.js';
import { generateAccessToken } from '../utils/token.js';
import { toUserResponse } from '../utils/userResponse.js';

const DUPLICATE_KEY_CODE = 11000;
const DUPLICATE_EMAIL_MESSAGE = 'An account with this email already exists';
const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';
const JWT_NOT_CONFIGURED_MESSAGE = 'Authentication service is not configured';

// A valid bcrypt hash (cost factor 12) of a random value that is never used
// as a real password. It is compared when no user exists so that unknown
// emails take a similar amount of time as known emails.
const DUMMY_PASSWORD_HASH = '$2b$12$LB5DKtm2FJ4XSov4p3.eFeZztTkw9wBTpNH3bdykxdk4xU3GoJGs6';

/**
 * Check that JWT configuration is valid before an account is created.
 * A missing or invalid JWT_SECRET must not leave an account behind after a
 * failed registration response.
 */
function ensureJwtConfiguration() {
  try {
    getJwtConfig();
  } catch {
    throw new ApiError(500, JWT_NOT_CONFIGURED_MESSAGE);
  }
}

function isDuplicateKeyError(error) {
  return Boolean(error) && error.code === DUPLICATE_KEY_CODE;
}

function getUserId(user) {
  return String(user._id ?? user.id);
}

/**
 * Register a new public account.
 *
 * The role is always set to the default engineer role. Client-supplied role,
 * isActive and passwordHash values are never accepted because the route
 * validates the body with a strict schema and this service builds the
 * document itself.
 */
export async function registerUser({ name, email, password }) {
  ensureJwtConfiguration();

  const existingUser = await User.exists({ email });

  if (existingUser) {
    throw new ApiError(409, DUPLICATE_EMAIL_MESSAGE);
  }

  const passwordHash = await hashPassword(password);

  // Sign before writing so a signing failure cannot leave a new account behind.
  const userId = new Types.ObjectId();
  const accessToken = generateAccessToken(String(userId));
  let user;

  try {
    user = await User.create({
      _id: userId,
      name,
      email,
      passwordHash,
      role: DEFAULT_USER_ROLE,
      isActive: true,
    });
  } catch (error) {
    // Concurrent registration requests can pass the exists check at the same
    // time. The unique email index rejects the second insert with code 11000.
    if (isDuplicateKeyError(error)) {
      throw new ApiError(409, DUPLICATE_EMAIL_MESSAGE);
    }

    throw error;
  }

  return {
    user: toUserResponse(user),
    accessToken,
  };
}

/**
 * Authenticate an account by email and password.
 *
 * All credential failures return the same generic message: incorrect
 * password, unknown email and inactive account. The passwordHash field is
 * explicitly selected only for this comparison and is never returned.
 */
export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const storedHash = typeof user?.passwordHash === 'string' ? user.passwordHash : '';
  const hashToCompare = storedHash.length > 0 ? storedHash : DUMMY_PASSWORD_HASH;
  const passwordMatches = await comparePassword(password, hashToCompare);

  if (!storedHash || !passwordMatches || user.isActive !== true) {
    throw new ApiError(401, INVALID_CREDENTIALS_MESSAGE);
  }

  const accessToken = generateAccessToken(getUserId(user));

  return {
    user: toUserResponse(user),
    accessToken,
  };
}

export default {
  registerUser,
  loginUser,
};
