/**
 * Build the safe public user response from an explicit allowlist of fields.
 *
 * Only id, name, email, role and createdAt are returned. Other fields,
 * including passwordHash, isActive and Mongoose internals, are never copied
 * into the response even when they are present on the source object.
 *
 * The function accepts a Mongoose document, a lean object or an already
 * converted safe user object. It does not mutate the source object.
 */
export function toUserResponse(user) {
  if (!user || typeof user !== 'object') {
    throw new TypeError('A user object is required');
  }

  const identifier = user._id ?? user.id;

  if (identifier === undefined || identifier === null || String(identifier).trim() === '') {
    throw new TypeError('A user identifier is required');
  }

  const createdAt = user.createdAt instanceof Date ? user.createdAt : new Date(user.createdAt);

  if (Number.isNaN(createdAt.getTime())) {
    throw new TypeError('A valid user creation timestamp is required');
  }

  return {
    id: String(identifier),
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: createdAt.toISOString(),
  };
}

export default toUserResponse;
