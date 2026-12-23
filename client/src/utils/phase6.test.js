import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canChangeStatus,
  canEditIncident,
  canManageAssignment,
  canProvideReopenAssignee,
  canReopenIncident,
  canResolveIncident,
  canUpdatePriority,
  canClaimIncident,
  getAssignmentCapabilities,
  PERMISSION_DENIED_MESSAGE,
} from './incidentPermissions.js';
import {
  ALLOWED_STATUS_TRANSITIONS,
  canEditNow,
  getLifecycleStages,
  getWorkflowActions,
  isAllowedStatusTransition,
} from './incidentWorkflow.js';
import {
  CONFLICT_TYPES,
  STALE_VERSION_CONFLICT_MESSAGE,
  classifyIncidentConflict,
  isStaleVersionConflict,
} from './incidentConflicts.js';
import {
  buildConflictResubmitPayload,
  buildIncidentUpdatePayload,
  getChangedEditableFields,
  getEditableDraft,
  validateComment,
  validateEditableDraft,
  validateReopenReason,
  validateResolutionNotes,
} from './incidentMutations.js';

const ADMIN = { id: 'a1', role: 'admin' };
const REPORTER = { id: 'e1', role: 'engineer' };
const ASSIGNEE = { id: 'e2', role: 'engineer' };
const OTHER = { id: 'e3', role: 'engineer' };

function incident(overrides = {}) {
  return {
    id: 'i1',
    status: 'reported',
    reportedBy: { id: 'e1', name: 'Reporter' },
    assignedTo: { id: 'e2', name: 'Assignee' },
    version: 3,
    ...overrides,
  };
}

test('permission message matches backend', () => {
  assert.equal(PERMISSION_DENIED_MESSAGE, 'You do not have permission to perform this action');
});

test('edit, priority and reopen permissions follow admin/reporter/assignee', () => {
  const inc = incident();
  for (const actor of [ADMIN, REPORTER, ASSIGNEE]) {
    assert.equal(canEditIncident(actor, inc), true);
    assert.equal(canUpdatePriority(actor, inc), true);
    assert.equal(canReopenIncident(actor, inc), true);
  }
  assert.equal(canEditIncident(OTHER, inc), false);
  assert.equal(canUpdatePriority(OTHER, inc), false);
  assert.equal(canReopenIncident(OTHER, inc), false);
});

test('status and resolve permissions are admin or assignee only', () => {
  const inc = incident();
  assert.equal(canChangeStatus(ADMIN, inc), true);
  assert.equal(canChangeStatus(ASSIGNEE, inc), true);
  assert.equal(canChangeStatus(REPORTER, inc), false);
  assert.equal(canChangeStatus(OTHER, inc), false);
  assert.equal(canResolveIncident(ASSIGNEE, inc), true);
  assert.equal(canResolveIncident(REPORTER, inc), false);
});

test('reopen assignee provision is admin or reporter only', () => {
  const inc = incident({ status: 'resolved' });
  assert.equal(canProvideReopenAssignee(ADMIN, inc), true);
  assert.equal(canProvideReopenAssignee(REPORTER, inc), true);
  assert.equal(canProvideReopenAssignee(ASSIGNEE, inc), false);
  assert.equal(canProvideReopenAssignee(OTHER, inc), false);
});

test('assignment rules mirror the backend matrix', () => {
  const unassigned = incident({ assignedTo: null });
  const assignedToE2 = incident({ assignedTo: { id: 'e2' } });

  // Admin can do anything.
  assert.equal(canManageAssignment(ADMIN, unassigned, 'e3'), true);
  assert.equal(canManageAssignment(ADMIN, assignedToE2, null), true);

  // Engineer claiming an unassigned incident.
  assert.equal(canManageAssignment(OTHER, unassigned, 'e3'), true);
  assert.equal(canManageAssignment(OTHER, unassigned, 'e2'), false);
  assert.equal(canManageAssignment(OTHER, unassigned, null), false);

  // Reporter can assign/reassign anyone, but cannot unassign another assignee.
  assert.equal(canManageAssignment(REPORTER, unassigned, 'e3'), true);
  assert.equal(canManageAssignment(REPORTER, assignedToE2, 'e3'), true);
  assert.equal(
    canManageAssignment(REPORTER, assignedToE2, null),
    false,
    'reporter cannot unassign someone else'
  );

  // Assignee can unassign self, cannot reassign to another engineer.
  assert.equal(canManageAssignment(ASSIGNEE, assignedToE2, null), true);
  assert.equal(canManageAssignment(ASSIGNEE, assignedToE2, 'e3'), false);
  assert.equal(
    canManageAssignment(ASSIGNEE, assignedToE2, 'e2'),
    true,
    'backend returns existing-assignment 409 later'
  );

  // Unrelated engineer cannot change assignment.
  assert.equal(canManageAssignment(OTHER, assignedToE2, null), false);
  assert.equal(canManageAssignment(OTHER, assignedToE2, 'e3'), false);

  assert.equal(canClaimIncident(OTHER, unassigned), true);
  assert.equal(canClaimIncident(OTHER, assignedToE2), false);
});

test('only engineers can claim an unassigned active incident', () => {
  const unassigned = incident({ assignedTo: null });
  assert.equal(canClaimIncident(ADMIN, unassigned), false);
  assert.equal(canClaimIncident(OTHER, { ...unassigned, status: 'resolved' }), false);
  assert.equal(canClaimIncident(REPORTER, { ...unassigned, assignedTo: OTHER }), false);
  assert.equal(canClaimIncident(OTHER, unassigned), true);
});

test('assignment capabilities hide resolved mutations and unrelated engineers', () => {
  const resolved = incident({ status: 'resolved' });
  const caps = getAssignmentCapabilities(ADMIN, resolved);
  assert.equal(caps.canOpen, true);
  assert.equal(caps.canAssignAnyTarget, false);
  assert.equal(caps.canUnassignAny, false);

  const otherCaps = getAssignmentCapabilities(OTHER, incident({ assignedTo: { id: 'e2' } }));
  assert.equal(otherCaps.canOpen, false);
  assert.equal(otherCaps.canAssignSelf, false);
  assert.equal(otherCaps.canUnassignSelf, false);
});

test('allowed status transitions match backend and exclude resolved', () => {
  assert.deepEqual(ALLOWED_STATUS_TRANSITIONS, {
    reported: ['investigating'],
    investigating: ['monitoring'],
    monitoring: ['investigating'],
    resolved: [],
  });
  assert.equal(isAllowedStatusTransition('reported', 'investigating'), true);
  assert.equal(isAllowedStatusTransition('investigating', 'monitoring'), true);
  assert.equal(isAllowedStatusTransition('monitoring', 'investigating'), true);
  assert.equal(isAllowedStatusTransition('monitoring', 'resolved'), false);
  assert.equal(isAllowedStatusTransition('reported', 'monitoring'), false);
  assert.equal(isAllowedStatusTransition('investigating', 'reported'), false);
  assert.equal(isAllowedStatusTransition('resolved', 'investigating'), false);
});

test('lifecycle stages use backend status and do not mark resolved after reopen', () => {
  const monitoring = getLifecycleStages('monitoring');
  assert.deepEqual(
    monitoring.map((stage) => stage.state),
    ['complete', 'complete', 'current', 'pending']
  );
  for (const stage of monitoring) {
    assert.equal('completedAt' in stage, false);
  }

  const reopened = getLifecycleStages('investigating');
  assert.deepEqual(
    reopened.map((stage) => stage.state),
    ['complete', 'current', 'pending', 'pending']
  );
  assert.equal(reopened[3].state, 'pending');
});

test('workflow actions are contextual and permission aware', () => {
  const unassigned = incident({ status: 'reported', assignedTo: null });
  const needAssignee = getWorkflowActions(ADMIN, unassigned);
  assert.equal(needAssignee.length, 1);
  assert.equal(needAssignee[0].id, 'start_investigation');
  assert.equal(needAssignee[0].allowed, false);
  assert.match(needAssignee[0].reason, /assign/i);

  assert.equal(
    getWorkflowActions(ASSIGNEE, unassigned).length,
    0,
    'an engineer who is not the assignee cannot change status'
  );
  const reporterActions = getWorkflowActions(REPORTER, unassigned);
  assert.equal(reporterActions.length, 0, 'reporter who is not assignee cannot change status');

  const monitoring = incident({ status: 'monitoring' });
  const assigneeActions = getWorkflowActions(ASSIGNEE, monitoring);
  assert.deepEqual(
    assigneeActions.map((action) => action.id),
    ['return_to_investigation', 'resolve']
  );

  const resolved = incident({ status: 'resolved' });
  assert.deepEqual(
    getWorkflowActions(ASSIGNEE, resolved).map((action) => action.id),
    ['reopen']
  );
  assert.equal(canEditNow(ADMIN, resolved), false);
  assert.equal(canEditNow(ADMIN, monitoring), true);
});

test('stale version conflicts are distinguished from other 409 errors', () => {
  const stale = { status: 409, message: STALE_VERSION_CONFLICT_MESSAGE };
  assert.equal(isStaleVersionConflict(stale), true);
  const classified = classifyIncidentConflict(stale);
  assert.equal(classified.type, CONFLICT_TYPES.STALE_VERSION);
  assert.equal(classified.requiresLatest, true);

  const others = [
    [
      'Resolved incidents cannot be modified until they are reopened',
      CONFLICT_TYPES.RESOLVED_RESTRICTION,
    ],
    ['Incidents must be resolved through the resolve endpoint', CONFLICT_TYPES.RESOLVE_ENDPOINT],
    [
      'Resolved incidents must be reopened before their status can change',
      CONFLICT_TYPES.REOPEN_REQUIRED,
    ],
    [
      'An incident must have an active assignee before investigation can start',
      CONFLICT_TYPES.MISSING_ACTIVE_ASSIGNEE,
    ],
    ['Invalid status transition from Reported to Monitoring', CONFLICT_TYPES.INVALID_TRANSITION],
    ['Incident is already in Monitoring status', CONFLICT_TYPES.UNCHANGED_STATUS],
    ['Incident already has priority P2', CONFLICT_TYPES.UNCHANGED_PRIORITY],
    ['Incident is already assigned to that engineer', CONFLICT_TYPES.EXISTING_ASSIGNMENT],
    ['Incident is not assigned to any engineer', CONFLICT_TYPES.NOT_ASSIGNED],
    ['Incident is already resolved', CONFLICT_TYPES.ALREADY_RESOLVED],
    ['Only incidents in Monitoring status can be resolved', CONFLICT_TYPES.WRONG_RESOLVE_STATE],
    ['Only resolved incidents can be reopened', CONFLICT_TYPES.NOT_RESOLVED],
    [
      'An active assignee is required to reopen this incident. Provide a replacement assignee.',
      CONFLICT_TYPES.MISSING_ACTIVE_ASSIGNEE,
    ],
    [
      'A replacement assignee is only allowed when the current assignee is inactive',
      CONFLICT_TYPES.REOPEN_REPLACEMENT_NOT_ALLOWED,
    ],
  ];

  for (const [message, type] of others) {
    const result = classifyIncidentConflict({ status: 409, message });
    assert.equal(result.type, type, message);
    assert.equal(result.isConflict, true);
    assert.equal(isStaleVersionConflict({ status: 409, message }), false);
  }

  const forbidden = classifyIncidentConflict({
    status: 403,
    message: 'You do not have permission to change the incident assignee',
  });
  assert.equal(forbidden.type, CONFLICT_TYPES.REOPEN_ASSIGNEE_FORBIDDEN);
  assert.equal(forbidden.isConflict, true);
});

test('edit drafts submit only changed fields with captured version', () => {
  const base = {
    title: 'Database outage',
    description: 'Primary database is not reachable from the app.',
    category: 'database',
    affectedService: 'Payments API',
    version: 4,
  };
  const draft = getEditableDraft(base);
  assert.deepEqual(getChangedEditableFields(base, draft), []);

  const edited = { ...draft, title: 'Database outage in EU', affectedService: ' Payments API ' };
  const changed = getChangedEditableFields(base, edited);
  assert.deepEqual(changed, ['title']);

  const payload = buildIncidentUpdatePayload({ draft: edited, changedFields: changed, version: 4 });
  assert.deepEqual(payload, { title: 'Database outage in EU', version: 4 });
  assert.equal('description' in payload, false);
  assert.equal('__v' in payload, false);

  // Conflict resubmit keeps the user's change and uses the latest version,
  // skipping a field another user already changed to the same value.
  const latest = { ...base, title: 'Database outage in EU', version: 5 };
  const resubmit = buildConflictResubmitPayload({
    draft: edited,
    changedFields: changed,
    latest,
  });
  assert.deepEqual(resubmit.fields, []);
  assert.deepEqual(resubmit.payload, { version: 5 });

  const resubmitStillDirty = buildConflictResubmitPayload({
    draft: { ...edited, title: 'Database outage in EU and US' },
    changedFields: changed,
    latest,
  });
  assert.deepEqual(resubmitStillDirty.fields, ['title']);
  assert.deepEqual(resubmitStillDirty.payload, {
    title: 'Database outage in EU and US',
    version: 5,
  });
});

test('text validators match backend limits', () => {
  assert.equal(
    validateEditableDraft({
      title: 'abc',
      description: 'short',
      category: 'database',
      affectedService: 'API',
    }).title,
    'Title must be at least 5 characters'
  );
  assert.equal(
    validateEditableDraft({
      title: 'Valid title',
      description: 'short',
      category: 'database',
      affectedService: 'API',
    }).description,
    'Description must be at least 10 characters'
  );
  assert.equal(
    validateEditableDraft({
      title: 'Valid title',
      description: 'Long enough description',
      category: 'bogus',
      affectedService: 'API',
    }).category,
    'Select a valid category'
  );
  assert.deepEqual(
    validateEditableDraft({
      title: 'Valid title',
      description: 'Long enough description',
      category: 'database',
      affectedService: 'API',
    }),
    {}
  );

  assert.equal(validateResolutionNotes('   '), 'Resolution notes are required');
  assert.equal(validateResolutionNotes('Fixed by restart'), '');
  assert.equal(validateReopenReason('  '), 'A reason for reopening is required');
  assert.equal(validateReopenReason('Investigating again'), '');
  assert.equal(validateComment('   '), 'Write a comment before sending');
  assert.equal(validateComment('Looks good'), '');
});
