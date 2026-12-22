import mongoose from 'mongoose';
import {
  DEFAULT_USER_ROLE,
  USER_ROLE_VALUES,
  USER_VALIDATION_LIMITS,
} from '../constants/user.constants.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_HASH_PATTERN = /^\$2[aby]\$(0[4-9]|[12]\d|3[01])\$[./A-Za-z0-9]{53}$/;

function hidePasswordHash(_document, returnedObject) {
  delete returnedObject.passwordHash;
  return returnedObject;
}

/**
 * User model for engineers and administrators.
 *
 * passwordHash uses select: false and is removed by the toJSON/toObject
 * transforms. Raw queries with .lean() and explicit projections bypass these
 * protections, so future services must use safe projections and never return
 * password hashes in API responses or logs.
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [
        USER_VALIDATION_LIMITS.NAME_MIN_LENGTH,
        `Name must be at least ${USER_VALIDATION_LIMITS.NAME_MIN_LENGTH} characters`,
      ],
      maxlength: [
        USER_VALIDATION_LIMITS.NAME_MAX_LENGTH,
        `Name must be at most ${USER_VALIDATION_LIMITS.NAME_MAX_LENGTH} characters`,
      ],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      maxlength: [
        USER_VALIDATION_LIMITS.EMAIL_MAX_LENGTH,
        `Email must be at most ${USER_VALIDATION_LIMITS.EMAIL_MAX_LENGTH} characters`,
      ],
      match: [EMAIL_PATTERN, 'Email must be a valid email address'],
      unique: true,
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
      validate: {
        validator: (value) => typeof value === 'string' && BCRYPT_HASH_PATTERN.test(value),
        message: 'Password hash must be a valid bcrypt hash',
      },
    },
    role: {
      type: String,
      required: [true, 'Role is required'],
      enum: {
        values: USER_ROLE_VALUES,
        message: `Role must be one of: ${USER_ROLE_VALUES.join(', ')}`,
      },
      default: DEFAULT_USER_ROLE,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  {
    collection: 'users',
    timestamps: true,
    strict: true,
    toJSON: {
      transform: hidePasswordHash,
    },
    toObject: {
      transform: hidePasswordHash,
    },
  }
);

const User = mongoose.model('User', userSchema);

export default User;
