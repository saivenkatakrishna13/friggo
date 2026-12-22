export const USER_ROLES = Object.freeze({
  ADMIN: 'admin',
  ENGINEER: 'engineer',
});

export const USER_ROLE_VALUES = Object.freeze(Object.values(USER_ROLES));

export const DEFAULT_USER_ROLE = USER_ROLES.ENGINEER;

export const USER_VALIDATION_LIMITS = Object.freeze({
  NAME_MIN_LENGTH: 2,
  NAME_MAX_LENGTH: 60,
  EMAIL_MAX_LENGTH: 254,
});
