import bcrypt from 'bcryptjs';

const BCRYPT_COST_FACTOR = 12;
const PASSWORD_MAX_BYTES = 72;

/**
 * Validate a plain-text password before hashing or comparing it.
 * Passwords are never trimmed or normalized.
 */
function validatePassword(password) {
  if (typeof password !== 'string') {
    throw new Error('Password must be a string.');
  }

  if (password.length === 0) {
    throw new Error('Password must not be empty.');
  }

  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    throw new Error('Password must not exceed 72 bytes.');
  }
}

/**
 * Hash a plain-text password with bcrypt using a cost factor of 12.
 */
export async function hashPassword(password) {
  validatePassword(password);

  try {
    const salt = await bcrypt.genSalt(BCRYPT_COST_FACTOR);
    return await bcrypt.hash(password, salt);
  } catch {
    throw new Error('Unable to hash password.');
  }
}

/**
 * Compare a plain-text password with a bcrypt hash.
 * Returns true when the password matches and false when it does not.
 */
export async function comparePassword(password, passwordHash) {
  validatePassword(password);

  if (typeof passwordHash !== 'string' || passwordHash.length === 0) {
    throw new Error('Password hash must be a non-empty string.');
  }

  try {
    return await bcrypt.compare(password, passwordHash);
  } catch {
    throw new Error('Unable to compare password.');
  }
}
