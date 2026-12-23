import User from '../models/User.js';
import { USER_ROLES, USER_VALIDATION_LIMITS } from '../constants/user.constants.js';
import ApiError from '../utils/ApiError.js';

const ENGINEER_LIST_LIMIT = 100;
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;
const ASSIGNEE_NOT_FOUND_MESSAGE = 'Assignee not found';
const ASSIGNEE_INACTIVE_MESSAGE = 'Assignee must be an active user';
const ASSIGNEE_ROLE_MESSAGE = 'Assignee must have the engineer role';
const INVALID_USER_ID_MESSAGE = 'A valid user identifier is required';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toAssigneeSummary(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    role: user.role,
  };
}

async function findUserById(userId, session) {
  if (typeof userId !== 'string' || !OBJECT_ID_PATTERN.test(userId)) {
    throw new ApiError(400, INVALID_USER_ID_MESSAGE);
  }

  let query = User.findById(userId).select('name role isActive');
  if (session) {
    query = query.session(session);
  }

  return query.lean();
}

/**
 * Validate that a user can be assigned to an incident. The user must exist,
 * be active and have the engineer role.
 */
export async function assertEligibleAssignee(userId, session) {
  const user = await findUserById(userId, session);

  if (!user) {
    throw new ApiError(404, ASSIGNEE_NOT_FOUND_MESSAGE);
  }

  if (user.isActive !== true) {
    throw new ApiError(400, ASSIGNEE_INACTIVE_MESSAGE);
  }

  if (user.role !== USER_ROLES.ENGINEER) {
    throw new ApiError(400, ASSIGNEE_ROLE_MESSAGE);
  }

  return toAssigneeSummary(user);
}

/**
 * Return an eligible engineer or null. Used where the caller needs a rule
 * decision, such as reopening a resolved incident.
 */
export async function findActiveEngineer(userId, session) {
  const user = await findUserById(userId, session);

  if (!user || user.isActive !== true || user.role !== USER_ROLES.ENGINEER) {
    return null;
  }

  return toAssigneeSummary(user);
}

/**
 * Return a readable name for activity messages. Never trusts client input.
 */
export async function getUserDisplayName(userId, session) {
  const user = await findUserById(userId, session);
  const name = typeof user?.name === 'string' ? user.name.trim() : '';
  return name.length > 0 ? name : 'Unknown user';
}

/**
 * List active engineers for assignment dropdowns. Returns only id, name and
 * role. Optional name search is escaped and length-limited.
 */
export async function listEngineers({ search } = {}) {
  const filter = { role: USER_ROLES.ENGINEER, isActive: true };
  const term = typeof search === 'string' ? search.trim() : '';

  if (term.length > 0) {
    const limitedTerm = term.slice(0, USER_VALIDATION_LIMITS.NAME_MAX_LENGTH);
    filter.name = { $regex: escapeRegex(limitedTerm), $options: 'i' };
  }

  const users = await User.find(filter)
    .sort({ name: 1, _id: 1 })
    .limit(ENGINEER_LIST_LIMIT)
    .select('name role')
    .lean();

  return users.map(toAssigneeSummary);
}

export default {
  assertEligibleAssignee,
  findActiveEngineer,
  getUserDisplayName,
  listEngineers,
};
