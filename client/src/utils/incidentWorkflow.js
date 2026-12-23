import {
  canChangeStatus,
  canEditIncident,
  canManageAssignment,
  canReopenIncident,
  canResolveIncident,
  canUpdatePriority,
  toIdString,
} from './incidentPermissions.js';

export const WORKFLOW_STAGES = Object.freeze([
  'reported',
  'investigating',
  'monitoring',
  'resolved',
]);

export const WORKFLOW_STAGE_LABELS = Object.freeze({
  reported: 'Reported',
  investigating: 'Investigating',
  monitoring: 'Monitoring',
  resolved: 'Resolved',
});

// Status endpoint transitions. Resolution and reopening use dedicated endpoints.
export const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
  reported: Object.freeze(['investigating']),
  investigating: Object.freeze(['monitoring']),
  monitoring: Object.freeze(['investigating']),
  resolved: Object.freeze([]),
});

export function isAllowedStatusTransition(currentStatus, nextStatus) {
  if (nextStatus === 'resolved') {
    return false;
  }
  const allowed = ALLOWED_STATUS_TRANSITIONS[currentStatus] ?? [];
  return allowed.includes(nextStatus);
}

/**
 * Lifecycle stage states from the backend status only. No historical
 * timestamps are invented. After a reopen the status is "investigating",
 * so the Resolved stage is shown as pending, not completed.
 */
export function getLifecycleStages(status) {
  const currentIndex = WORKFLOW_STAGES.indexOf(status);

  return WORKFLOW_STAGES.map((stage, index) => {
    let state = 'pending';
    if (currentIndex >= 0) {
      if (index < currentIndex) {
        state = 'complete';
      } else if (index === currentIndex) {
        state = 'current';
      }
    }
    return {
      status: stage,
      label: WORKFLOW_STAGE_LABELS[stage],
      state,
    };
  });
}

/**
 * Contextual workflow actions for the detail workspace. Unavailable actions
 * carry a short reason, and are hidden when the actor lacks permission.
 */
export function getWorkflowActions(actor, incident) {
  if (!incident) {
    return [];
  }

  const actions = [];
  const status = incident.status;
  const assigneeId = toIdString(incident.assignedTo);
  const statusAllowed = canChangeStatus(actor, incident);
  const resolved = status === 'resolved';

  if (status === 'reported') {
    if (statusAllowed) {
      actions.push({
        id: 'start_investigation',
        kind: 'status',
        label: 'Start investigation',
        nextStatus: 'investigating',
        allowed: Boolean(assigneeId),
        reason: assigneeId ? null : 'Assign an active engineer before investigation can start.',
        needsAssignee: !assigneeId,
      });
    }
  }

  if (status === 'investigating') {
    if (statusAllowed) {
      actions.push({
        id: 'start_monitoring',
        kind: 'status',
        label: 'Move to monitoring',
        nextStatus: 'monitoring',
        allowed: true,
        reason: null,
      });
    }
  }

  if (status === 'monitoring') {
    if (statusAllowed) {
      actions.push({
        id: 'return_to_investigation',
        kind: 'status',
        label: 'Return to investigating',
        nextStatus: 'investigating',
        allowed: true,
        reason: null,
      });
      actions.push({
        id: 'resolve',
        kind: 'resolve',
        label: 'Resolve incident',
        allowed: canResolveIncident(actor, incident),
        reason: canResolveIncident(actor, incident)
          ? null
          : 'Only an admin or the current assignee can resolve this incident.',
      });
    }
  }

  if (resolved) {
    const reopenAllowed = canReopenIncident(actor, incident);
    if (reopenAllowed) {
      actions.push({
        id: 'reopen',
        kind: 'reopen',
        label: 'Reopen incident',
        allowed: true,
        reason: null,
      });
    }
  }

  return actions;
}

export function canEditNow(actor, incident) {
  if (!incident || incident.status === 'resolved') {
    return false;
  }
  return canEditIncident(actor, incident);
}

export function canUpdatePriorityNow(actor, incident) {
  if (!incident || incident.status === 'resolved') {
    return false;
  }
  return canUpdatePriority(actor, incident);
}

/**
 * Explain why a mutation is unavailable on a resolved incident.
 */
export function getResolvedRestriction(incident) {
  if (incident?.status === 'resolved') {
    return 'Reopen this incident before changing its details, assignment, priority or status. Comments are still allowed.';
  }
  return null;
}

export function canAssignNow(actor, incident, nextAssigneeId) {
  if (!incident || incident.status === 'resolved') {
    return false;
  }
  return canManageAssignment(actor, incident, nextAssigneeId);
}

export default {
  WORKFLOW_STAGES,
  WORKFLOW_STAGE_LABELS,
  ALLOWED_STATUS_TRANSITIONS,
  isAllowedStatusTransition,
  getLifecycleStages,
  getWorkflowActions,
  canEditNow,
  canUpdatePriorityNow,
  getResolvedRestriction,
  canAssignNow,
};
