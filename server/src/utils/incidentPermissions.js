import {
  INCIDENT_STATUSES,
  INCIDENT_STATUS_LABELS,
  INCIDENT_STATUS_TRANSITIONS,
} from '../constants/incident.constants.js';
import { USER_ROLES } from '../constants/user.constants.js';
import ApiError from './ApiError.js';

const PERMISSION_DENIED_MESSAGE = 'You do not have permission to perform this action';

/**
 * Read an identifier from an ObjectId, a populated object or a safe user.
 */
export function toIdString(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'object') {
    if (value._id !== undefined && value._id !== null) {
      return String(value._id);
    }

    if (value.id !== undefined && value.id !== null) {
      return String(value.id);
    }
  }

  return String(value);
}

function getActorId(actor) {
  return toIdString(actor?.id ?? actor?._id);
}

export function isAdmin(actor) {
  return actor?.role === USER_ROLES.ADMIN;
}

export function isReporter(actor, incident) {
  const reporterId = toIdString(incident?.reportedBy);
  const actorId = getActorId(actor);
  return Boolean(reporterId) && reporterId === actorId;
}

export function isAssignee(actor, incident) {
  const assigneeId = toIdString(incident?.assignedTo);
  const actorId = getActorId(actor);
  return Boolean(assigneeId) && assigneeId === actorId;
}

/** Admin or an engineer who reported or is assigned to the incident. */
export function canEditIncident(actor, incident) {
  return isAdmin(actor) || isReporter(actor, incident) || isAssignee(actor, incident);
}

/** Admin or an engineer who reported or is assigned to the incident. */
export function canUpdatePriority(actor, incident) {
  return canEditIncident(actor, incident);
}

/** Admin or the current assignee. */
export function canChangeStatus(actor, incident) {
  return isAdmin(actor) || isAssignee(actor, incident);
}

/** Admin or the current assignee. */
export function canResolveIncident(actor, incident) {
  return canChangeStatus(actor, incident);
}

/** Admin, the reporter or the assignee of the resolved incident. */
export function canReopenIncident(actor, incident) {
  return canEditIncident(actor, incident);
}

/** Only an admin or the reporter may supply a replacement on reopen. */
export function canProvideReopenAssignee(actor, incident) {
  return isAdmin(actor) || isReporter(actor, incident);
}

/**
 * Check assignment and unassignment permissions.
 *
 * - Admin: assign, reassign or unassign any active incident.
 * - Engineer who reported the incident: assign or reassign it.
 * - Engineer: claim an unassigned incident for themselves.
 * - Engineer: unassign themselves from an incident.
 * - Other engineers cannot change the assignment.
 */
export function canManageAssignment(actor, incident, nextAssigneeId) {
  if (isAdmin(actor)) {
    return true;
  }

  if (!actor || typeof actor.role !== 'string') {
    return false;
  }

  const actorId = getActorId(actor);
  const currentAssigneeId = toIdString(incident?.assignedTo);
  const nextId =
    nextAssigneeId === null || nextAssigneeId === undefined ? null : String(nextAssigneeId);

  if (nextId === null) {
    if (currentAssigneeId === null) {
      return isReporter(actor, incident);
    }

    return currentAssigneeId === actorId;
  }

  if (currentAssigneeId === null) {
    return isReporter(actor, incident) || nextId === actorId;
  }

  if (currentAssigneeId === nextId) {
    return isReporter(actor, incident) || currentAssigneeId === actorId;
  }

  return isReporter(actor, incident);
}

export function assertPermission(allowed) {
  if (!allowed) {
    throw new ApiError(403, PERMISSION_DENIED_MESSAGE);
  }
}

export function getStatusLabel(status) {
  return INCIDENT_STATUS_LABELS[status] ?? status;
}

/**
 * Check whether the status endpoint allows a transition. Resolution and
 * reopening are only allowed through their dedicated endpoints.
 */
export function isAllowedStatusTransition(currentStatus, nextStatus) {
  if (nextStatus === INCIDENT_STATUSES.RESOLVED) {
    return false;
  }

  const allowedStatuses = INCIDENT_STATUS_TRANSITIONS[currentStatus] ?? [];
  return allowedStatuses.includes(nextStatus);
}

export { PERMISSION_DENIED_MESSAGE };

export default {
  toIdString,
  isAdmin,
  isReporter,
  isAssignee,
  canEditIncident,
  canUpdatePriority,
  canChangeStatus,
  canResolveIncident,
  canReopenIncident,
  canProvideReopenAssignee,
  canManageAssignment,
  assertPermission,
  getStatusLabel,
  isAllowedStatusTransition,
};
