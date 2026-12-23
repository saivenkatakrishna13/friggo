import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/incidentflow_test';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.JWT_EXPIRES_IN = '1h';

const {
  canChangeStatus,
  canEditIncident,
  canManageAssignment,
  canProvideReopenAssignee,
  canReopenIncident,
  canResolveIncident,
  canUpdatePriority,
  getStatusLabel,
  isAllowedStatusTransition,
} = await import('../src/utils/incidentPermissions.js');
const { formatIncidentNumber, generateIncidentNumber } =
  await import('../src/utils/incidentNumber.js');
const { buildPagination, getPaginationSkip } = await import('../src/utils/pagination.js');
const { default: Counter } = await import('../src/models/Counter.js');
const { createQuery, restoreAll, stubMethod } = await import('./incidentTestUtils.js');
const { default: mongoose } = await import('mongoose');

const ADMIN = { id: '607f1f77bcf86cd799439001', role: 'admin' };
const REPORTER = { id: '607f1f77bcf86cd799439002', role: 'engineer' };
const ASSIGNEE = { id: '607f1f77bcf86cd799439003', role: 'engineer' };
const OTHER = { id: '607f1f77bcf86cd799439004', role: 'engineer' };
const UNRELATED_ID = '607f1f77bcf86cd799439005';

function buildIncident(overrides = {}) {
  return {
    reportedBy: new mongoose.Types.ObjectId(REPORTER.id),
    assignedTo: new mongoose.Types.ObjectId(ASSIGNEE.id),
    status: 'investigating',
    ...overrides,
  };
}

afterEach(() => {
  restoreAll();
});

test('admin can edit, prioritize, change status, resolve, reopen and manage assignment', () => {
  const incident = buildIncident();

  assert.equal(canEditIncident(ADMIN, incident), true);
  assert.equal(canUpdatePriority(ADMIN, incident), true);
  assert.equal(canChangeStatus(ADMIN, incident), true);
  assert.equal(canResolveIncident(ADMIN, incident), true);
  assert.equal(canReopenIncident(ADMIN, incident), true);
  assert.equal(canProvideReopenAssignee(ADMIN, incident), true);
  assert.equal(canManageAssignment(ADMIN, incident, UNRELATED_ID), true);
  assert.equal(canManageAssignment(ADMIN, incident, null), true);
});

test('reporter and assignee engineers can edit and prioritize their incidents', () => {
  const incident = buildIncident();

  for (const actor of [REPORTER, ASSIGNEE]) {
    assert.equal(canEditIncident(actor, incident), true);
    assert.equal(canUpdatePriority(actor, incident), true);
    assert.equal(canReopenIncident(actor, incident), true);
  }
});

test('an unrelated engineer cannot edit, prioritize, change status, resolve or reopen', () => {
  const incident = buildIncident();

  assert.equal(canEditIncident(OTHER, incident), false);
  assert.equal(canUpdatePriority(OTHER, incident), false);
  assert.equal(canChangeStatus(OTHER, incident), false);
  assert.equal(canResolveIncident(OTHER, incident), false);
  assert.equal(canReopenIncident(OTHER, incident), false);
  assert.equal(canProvideReopenAssignee(OTHER, incident), false);
});

test('only the current assignee or an admin can change status or resolve', () => {
  const incident = buildIncident();

  assert.equal(canChangeStatus(ASSIGNEE, incident), true);
  assert.equal(canResolveIncident(ASSIGNEE, incident), true);
  assert.equal(canChangeStatus(REPORTER, incident), false);
  assert.equal(canResolveIncident(REPORTER, incident), false);
});

test('engineers can claim unassigned incidents for themselves but not assign others', () => {
  const incident = buildIncident({ assignedTo: null });

  assert.equal(canManageAssignment(OTHER, incident, OTHER.id), true);
  assert.equal(canManageAssignment(REPORTER, incident, UNRELATED_ID), true);
  assert.equal(canManageAssignment(OTHER, incident, UNRELATED_ID), false);
});

test('reporter can reassign; unrelated engineers cannot take over an assigned incident', () => {
  const incident = buildIncident();

  assert.equal(canManageAssignment(REPORTER, incident, UNRELATED_ID), true);
  assert.equal(canManageAssignment(OTHER, incident, OTHER.id), false);
  assert.equal(canManageAssignment(OTHER, incident, UNRELATED_ID), false);
});

test('assignee can unassign themselves but not someone else', () => {
  const incident = buildIncident();

  assert.equal(canManageAssignment(ASSIGNEE, incident, null), true);
  assert.equal(canManageAssignment(REPORTER, incident, null), false);
  assert.equal(canManageAssignment(OTHER, incident, null), false);
});

test('handles populated user references and null assignments in permissions', () => {
  const incident = buildIncident({
    reportedBy: { _id: REPORTER.id, name: 'Reporter' },
    assignedTo: { _id: ASSIGNEE.id, name: 'Assignee' },
  });

  assert.equal(canEditIncident(REPORTER, incident), true);
  assert.equal(canManageAssignment(ASSIGNEE, incident, null), true);
  assert.equal(canEditIncident({ id: REPORTER.id, role: 'engineer' }, { reportedBy: null }), false);
  assert.equal(canManageAssignment(ASSIGNEE, { assignedTo: null }, null), false);
});

test('status workflow allows only the documented transitions', () => {
  assert.equal(isAllowedStatusTransition('reported', 'investigating'), true);
  assert.equal(isAllowedStatusTransition('investigating', 'monitoring'), true);
  assert.equal(isAllowedStatusTransition('monitoring', 'investigating'), true);

  assert.equal(isAllowedStatusTransition('reported', 'monitoring'), false);
  assert.equal(isAllowedStatusTransition('reported', 'resolved'), false);
  assert.equal(isAllowedStatusTransition('investigating', 'reported'), false);
  assert.equal(isAllowedStatusTransition('investigating', 'resolved'), false);
  assert.equal(isAllowedStatusTransition('monitoring', 'resolved'), false);
  assert.equal(isAllowedStatusTransition('resolved', 'investigating'), false);
  assert.equal(isAllowedStatusTransition('investigating', 'investigating'), false);
  assert.equal(isAllowedStatusTransition('unknown', 'investigating'), false);
});

test('status labels are readable for messages', () => {
  assert.equal(getStatusLabel('reported'), 'Reported');
  assert.equal(getStatusLabel('investigating'), 'Investigating');
  assert.equal(getStatusLabel('monitoring'), 'Monitoring');
  assert.equal(getStatusLabel('resolved'), 'Resolved');
});

test('formatIncidentNumber formats at least four digits and keeps ordering', () => {
  assert.equal(formatIncidentNumber(1), 'INC-0001');
  assert.equal(formatIncidentNumber(2), 'INC-0002');
  assert.equal(formatIncidentNumber(3), 'INC-0003');
  assert.equal(formatIncidentNumber(10), 'INC-0010');
  assert.equal(formatIncidentNumber(100), 'INC-0100');
  assert.equal(formatIncidentNumber(1000), 'INC-1000');
  assert.equal(formatIncidentNumber(10000), 'INC-10000');
});

test('formatIncidentNumber rejects values that are not positive safe integers', () => {
  for (const value of [
    0,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    assert.throws(() => formatIncidentNumber(value), RangeError);
  }
});

test('generateIncidentNumber increments the counter atomically with upsert', async () => {
  let seq = 0;
  const calls = stubMethod(Counter, 'findOneAndUpdate', () => {
    seq += 1;
    const issued = seq;
    return createQuery(() => ({ _id: 'incident', seq: issued }));
  });
  const session = { id: 'session-1' };

  const [first, second] = await Promise.all([
    generateIncidentNumber(session),
    generateIncidentNumber(session),
  ]);

  assert.deepEqual([first, second].sort(), ['INC-0001', 'INC-0002']);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0][0], { _id: 'incident' });
  assert.deepEqual(calls[0][1], { $inc: { seq: 1 } });
  assert.equal(calls[0][2].upsert, true);
  assert.equal(calls[0][2].new, true);
  assert.equal(calls[0][2].session, session);
});

test('generateIncidentNumber rejects invalid counter values', async () => {
  stubMethod(Counter, 'findOneAndUpdate', () => createQuery(() => ({ _id: 'incident', seq: 0 })));

  await assert.rejects(generateIncidentNumber(), /invalid sequence value/i);

  stubMethod(Counter, 'findOneAndUpdate', () =>
    createQuery(() => ({ _id: 'incident', seq: Number.NaN }))
  );

  await assert.rejects(generateIncidentNumber(), /invalid sequence value/i);
});

test('Counter model validates document fields and configuration', async () => {
  const valid = new Counter({ _id: 'incident', seq: 1 });
  await valid.validate();

  for (const overrides of [
    { _id: undefined },
    { _id: 'incident', seq: -1 },
    { _id: 'incident', seq: 1.5 },
  ]) {
    const invalid = new Counter(overrides);
    await assert.rejects(invalid.validate());
  }

  assert.equal(Counter.schema.options.collection, 'counters');
  assert.equal(Counter.schema.options.versionKey, false);
  assert.equal(Counter.schema.path('_id').instance, 'String');
});

test('pagination helper calculates totals and page flags', () => {
  assert.equal(getPaginationSkip(1, 10), 0);
  assert.equal(getPaginationSkip(3, 20), 40);

  assert.deepEqual(buildPagination({ page: 1, limit: 10, totalItems: 0 }), {
    page: 1,
    limit: 10,
    totalItems: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  assert.deepEqual(buildPagination({ page: 2, limit: 10, totalItems: 25 }), {
    page: 2,
    limit: 10,
    totalItems: 25,
    totalPages: 3,
    hasNextPage: true,
    hasPreviousPage: true,
  });

  assert.deepEqual(buildPagination({ page: 3, limit: 10, totalItems: 25 }), {
    page: 3,
    limit: 10,
    totalItems: 25,
    totalPages: 3,
    hasNextPage: false,
    hasPreviousPage: true,
  });
});
