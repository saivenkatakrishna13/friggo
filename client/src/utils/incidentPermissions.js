/**
 * Client-side mirror of server/src/utils/incidentPermissions.js.
 * Keep the logic identical to the backend rules.
 */

export const PERMISSION_DENIED_MESSAGE = 'You do not have permission to perform this action';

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
  return actor?.role === 'admin';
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

export function canEditIncident(actor, incident) {
  return isAdmin(actor) || isReporter(actor, incident) || isAssignee(actor, incident);
}

export function canUpdatePriority(actor, incident) {
  return canEditIncident(actor, incident);
}

export function canChangeStatus(actor, incident) {
  return isAdmin(actor) || isAssignee(actor, incident);
}

export function canResolveIncident(actor, incident) {
  return canChangeStatus(actor, incident);
}

export function canReopenIncident(actor, incident) {
  return canEditIncident(actor, incident);
}

export function canProvideReopenAssignee(actor, incident) {
  return isAdmin(actor) || isReporter(actor, incident);
}

/**
 * Mirror of the backend assignment rules.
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

/**
 * True when the actor can claim an unassigned incident for themselves.
 */
export function canClaimIncident(actor, incident) {
  if (!actor || !incident) {
    return false;
  }
  if (toIdString(incident.assignedTo) !== null) {
    return false;
  }
  return incident.status !== 'resolved' && actor.role === 'engineer' && Boolean(getActorId(actor));
}

/**
 * True when the actor can open the assignment dialog for this incident.
 */
export function canOpenAssignmentDialog(actor, incident) {
  if (!actor || !incident) {
    return false;
  }
  if (isAdmin(actor) || isReporter(actor, incident)) {
    return true;
  }
  const currentAssigneeId = toIdString(incident.assignedTo);
  if (currentAssigneeId === null) {
    return actor.role === 'engineer';
  }
  return currentAssigneeId === getActorId(actor);
}

export function canUnassignCurrentUser(actor, incident) {
  const currentAssigneeId = toIdString(incident?.assignedTo);
  return Boolean(currentAssigneeId) && currentAssigneeId === getActorId(actor);
}

export function getAssignmentCapabilities(actor, incident) {
  const actorId = getActorId(actor);
  const assigneeId = toIdString(incident?.assignedTo);
  const isAdminActor = isAdmin(actor);
  const reporter = isReporter(actor, incident);
  const isEngineer = actor?.role === 'engineer';

  return {
    canOpen: canOpenAssignmentDialog(actor, incident),
    canAssignAnyTarget:
      (isAdminActor || (reporter && isEngineer)) && incident?.status !== 'resolved',
    canAssignSelf:
      isEngineer &&
      incident?.status !== 'resolved' &&
      canManageAssignment(actor, incident, actorId),
    canUnassignAny: isAdminActor && incident?.status !== 'resolved',
    canUnassignSelf:
      isEngineer &&
      incident?.status !== 'resolved' &&
      Boolean(assigneeId) &&
      assigneeId === actorId,
    isCurrentUserAssignee: Boolean(assigneeId) && assigneeId === actorId,
  };
}

export function getStatusLabel(status, labels = {}) {
  return labels[status] ?? status;
}

export default {
  PERMISSION_DENIED_MESSAGE,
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
  canClaimIncident,
  canOpenAssignmentDialog,
  canUnassignCurrentUser,
  getAssignmentCapabilities,
};
