export const STALE_VERSION_CONFLICT_MESSAGE =
  'This incident has been updated by another user. Refresh and try again.';

export const RESOLVED_RESTRICTION_MESSAGE =
  'Resolved incidents cannot be modified until they are reopened';

export const REOPEN_ASSIGNEE_REQUIRED_MESSAGE =
  'An active assignee is required to reopen this incident. Provide a replacement assignee.';

export const REOPEN_REPLACEMENT_NOT_ALLOWED_MESSAGE =
  'A replacement assignee is only allowed when the current assignee is inactive';

export const REOPEN_ASSIGNEE_FORBIDDEN_MESSAGE =
  'You do not have permission to change the incident assignee';

const CONFLICT_TYPES = Object.freeze({
  STALE_VERSION: 'stale_version',
  RESOLVED_RESTRICTION: 'resolved_restriction',
  RESOLVE_ENDPOINT: 'resolve_endpoint',
  REOPEN_REQUIRED: 'reopen_required',
  MISSING_ACTIVE_ASSIGNEE: 'missing_active_assignee',
  INVALID_TRANSITION: 'invalid_transition',
  UNCHANGED_STATUS: 'unchanged_status',
  UNCHANGED_PRIORITY: 'unchanged_priority',
  EXISTING_ASSIGNMENT: 'existing_assignment',
  NOT_ASSIGNED: 'not_assigned',
  ALREADY_RESOLVED: 'already_resolved',
  WRONG_RESOLVE_STATE: 'wrong_resolve_state',
  NOT_RESOLVED: 'not_resolved',
  REOPEN_REPLACEMENT_NOT_ALLOWED: 'reopen_replacement_not_allowed',
  REOPEN_ASSIGNEE_FORBIDDEN: 'reopen_assignee_forbidden',
  INACTIVE_ASSIGNEE: 'inactive_assignee',
  PERMISSION_DENIED: 'permission_denied',
  OTHER: 'other',
});

export { CONFLICT_TYPES };

function normalizeMessage(error) {
  return typeof error?.message === 'string' ? error.message.trim() : '';
}

/**
 * Classify a mutation error so the UI can show the right recovery step.
 */
export function classifyIncidentConflict(error) {
  const status = error?.status;
  const message = normalizeMessage(error);

  if (!error) {
    return { type: CONFLICT_TYPES.OTHER, message: '', isConflict: false };
  }

  if (message === STALE_VERSION_CONFLICT_MESSAGE) {
    return {
      type: CONFLICT_TYPES.STALE_VERSION,
      message,
      isConflict: true,
      requiresLatest: true,
    };
  }

  if (message === RESOLVED_RESTRICTION_MESSAGE) {
    return { type: CONFLICT_TYPES.RESOLVED_RESTRICTION, message, isConflict: true };
  }
  if (message === 'Incidents must be resolved through the resolve endpoint') {
    return { type: CONFLICT_TYPES.RESOLVE_ENDPOINT, message, isConflict: true };
  }
  if (message === 'Resolved incidents must be reopened before their status can change') {
    return { type: CONFLICT_TYPES.REOPEN_REQUIRED, message, isConflict: true };
  }
  if (message === 'An incident must have an active assignee before investigation can start') {
    return { type: CONFLICT_TYPES.MISSING_ACTIVE_ASSIGNEE, message, isConflict: true };
  }
  if (message.startsWith('Invalid status transition from ')) {
    return { type: CONFLICT_TYPES.INVALID_TRANSITION, message, isConflict: true };
  }
  if (message.startsWith('Incident is already in ') && message.endsWith(' status')) {
    return { type: CONFLICT_TYPES.UNCHANGED_STATUS, message, isConflict: true };
  }
  if (message.startsWith('Incident already has priority ')) {
    return { type: CONFLICT_TYPES.UNCHANGED_PRIORITY, message, isConflict: true };
  }
  if (message === 'Incident is already assigned to that engineer') {
    return { type: CONFLICT_TYPES.EXISTING_ASSIGNMENT, message, isConflict: true };
  }
  if (message === 'Incident is not assigned to any engineer') {
    return { type: CONFLICT_TYPES.NOT_ASSIGNED, message, isConflict: true };
  }
  if (message === 'Incident is already resolved') {
    return { type: CONFLICT_TYPES.ALREADY_RESOLVED, message, isConflict: true };
  }
  if (message === 'Only incidents in Monitoring status can be resolved') {
    return { type: CONFLICT_TYPES.WRONG_RESOLVE_STATE, message, isConflict: true };
  }
  if (message === 'Only resolved incidents can be reopened') {
    return { type: CONFLICT_TYPES.NOT_RESOLVED, message, isConflict: true };
  }
  if (message === REOPEN_ASSIGNEE_REQUIRED_MESSAGE) {
    return {
      type: CONFLICT_TYPES.MISSING_ACTIVE_ASSIGNEE,
      message,
      isConflict: true,
      needsReplacement: true,
    };
  }
  if (message === REOPEN_REPLACEMENT_NOT_ALLOWED_MESSAGE) {
    return { type: CONFLICT_TYPES.REOPEN_REPLACEMENT_NOT_ALLOWED, message, isConflict: true };
  }
  if (status === 403 && message === REOPEN_ASSIGNEE_FORBIDDEN_MESSAGE) {
    return { type: CONFLICT_TYPES.REOPEN_ASSIGNEE_FORBIDDEN, message, isConflict: true };
  }
  if (message === 'Assignee must be an active user') {
    return { type: CONFLICT_TYPES.INACTIVE_ASSIGNEE, message, isConflict: true };
  }
  if (status === 403) {
    return { type: CONFLICT_TYPES.PERMISSION_DENIED, message, isConflict: false };
  }

  return { type: CONFLICT_TYPES.OTHER, message, isConflict: status === 409 };
}

export function isStaleVersionConflict(error) {
  return classifyIncidentConflict(error).type === CONFLICT_TYPES.STALE_VERSION;
}

export default {
  STALE_VERSION_CONFLICT_MESSAGE,
  CONFLICT_TYPES,
  classifyIncidentConflict,
  isStaleVersionConflict,
};
