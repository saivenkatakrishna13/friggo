import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/incidentflow_test';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.JWT_EXPIRES_IN = '1h';

const {
  Incident,
  authHeaderFor,
  createDetailFromDoc,
  createFakeIncidentDoc,
  createFakeUser,
  createQuery,
  createTestApp,
  mongoose,
  request,
  restoreAll,
  stubActivityCreate,
  stubMethod,
  stubTransactionSession,
  stubUserLookup,
} = await import('./incidentTestUtils.js');

const BASE_URL = '/api/v1/incidents';

afterEach(() => {
  restoreAll();
});

function createUsers() {
  const reporter = createFakeUser({ name: 'Sai Krishna', email: 'sai@example.com' });
  const assignee = createFakeUser({ name: 'Priya Sharma', email: 'priya@example.com' });
  const other = createFakeUser({ name: 'Arjun Rao', email: 'arjun@example.com' });
  const admin = createFakeUser({ name: 'Admin User', role: 'admin', email: 'admin@example.com' });
  const inactive = createFakeUser({
    name: 'Former Engineer',
    isActive: false,
    email: 'former@example.com',
  });
  return {
    reporter,
    assignee,
    other,
    admin,
    inactive,
    all: [reporter, assignee, other, admin, inactive],
  };
}

function setupRequest({ actor, users, doc }) {
  const userList = Array.isArray(users) ? users : users.all;
  const lookup = (id) => userList.find((user) => String(user._id) === id) ?? null;
  stubUserLookup(userList);
  const tx = stubTransactionSession();
  const activities = stubActivityCreate();
  stubMethod(Incident, 'findById', () =>
    createQuery((state) => (state.lean ? createDetailFromDoc(doc, lookup) : doc))
  );
  return {
    app: createTestApp(),
    token: authHeaderFor(actor),
    tx,
    activities,
    lookup,
  };
}

function createResolvedDoc(users, overrides = {}) {
  return createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    status: 'resolved',
    resolutionNotes: 'Restarted the failed payment service and corrected the connection pool.',
    resolvedAt: new Date('2026-01-06T10:00:00.000Z'),
    resolvedBy: users.reporter._id,
    __v: 4,
    ...overrides,
  });
}

// ---------------------------------------------------------------------------
// Status workflow
// ---------------------------------------------------------------------------

test('PATCH /api/v1/incidents/:id/status moves a reported incident to investigating for its assignee', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    status: 'reported',
    __v: 0,
  });
  const setup = setupRequest({ actor: users.assignee, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/status`)
    .set('Authorization', setup.token)
    .send({ status: 'investigating', version: 0 });

  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Incident status updated successfully');
  assert.equal(response.body.data.incident.status, 'investigating');
  assert.equal(response.body.data.incident.version, 1);
  assert.equal(doc.status, 'investigating');
  assert.equal(doc.saveCalls.length, 1);
  assert.equal(doc.saveCalls[0].session, setup.tx.sessions[0]);

  assert.equal(setup.activities.length, 1);
  const { payload, options } = setup.activities[0];
  assert.equal(payload.action, 'status_changed');
  assert.equal(payload.message, 'Status changed from Reported to Investigating.');
  assert.deepEqual(payload.changes, [
    { field: 'status', previousValue: 'reported', newValue: 'investigating' },
  ]);
  assert.equal(options.session, setup.tx.sessions[0]);
  assert.equal(setup.tx.ended, 1);
});

test('PATCH /api/v1/incidents/:id/status lets an admin move investigating to monitoring', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    status: 'investigating',
  });
  const setup = setupRequest({ actor: users.admin, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/status`)
    .set('Authorization', setup.token)
    .send({ status: 'monitoring', version: 0 });

  assert.equal(response.status, 200);
  assert.equal(doc.status, 'monitoring');
  assert.equal(
    setup.activities[0].payload.message,
    'Status changed from Investigating to Monitoring.'
  );
});

test('PATCH /api/v1/incidents/:id/status lets the assignee move monitoring back to investigating', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    status: 'monitoring',
  });
  const setup = setupRequest({ actor: users.assignee, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/status`)
    .set('Authorization', setup.token)
    .send({ status: 'investigating', version: 0 });

  assert.equal(response.status, 200);
  assert.equal(doc.status, 'investigating');
  assert.equal(
    setup.activities[0].payload.message,
    'Status changed from Monitoring to Investigating.'
  );
});

test('PATCH /api/v1/incidents/:id/status rejects invalid status transitions with 409', async () => {
  const users = createUsers();
  const cases = [
    {
      status: 'reported',
      next: 'monitoring',
      message: 'Invalid status transition from Reported to Monitoring',
    },
    {
      status: 'investigating',
      next: 'reported',
      message: 'Invalid status transition from Investigating to Reported',
    },
    {
      status: 'monitoring',
      next: 'reported',
      message: 'Invalid status transition from Monitoring to Reported',
    },
    {
      status: 'investigating',
      next: 'investigating',
      message: 'Incident is already in Investigating status',
    },
  ];

  for (const { status, next, message } of cases) {
    restoreAll();
    const doc = createFakeIncidentDoc({
      reportedBy: users.reporter._id,
      assignedTo: users.assignee._id,
      status,
    });
    const setup = setupRequest({ actor: users.admin, users, doc });

    const response = await request(setup.app)
      .patch(`${BASE_URL}/${doc._id}/status`)
      .set('Authorization', setup.token)
      .send({ status: next, version: 0 });

    assert.equal(response.status, 409, `Expected 409 for ${status} -> ${next}`);
    assert.equal(response.body.message, message);
    assert.equal(doc.saveCalls.length, 0);
    assert.equal(setup.activities.length, 0);
    assert.equal(setup.tx.ended, 1);
  }
});

test('PATCH /api/v1/incidents/:id/status rejects direct resolution through the status endpoint', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    status: 'monitoring',
  });
  const setup = setupRequest({ actor: users.admin, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/status`)
    .set('Authorization', setup.token)
    .send({ status: 'resolved', version: 0 });

  assert.equal(response.status, 409);
  assert.equal(response.body.message, 'Incidents must be resolved through the resolve endpoint');
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('PATCH /api/v1/incidents/:id/status rejects direct reopening of a resolved incident', async () => {
  const users = createUsers();
  const doc = createResolvedDoc(users);
  const setup = setupRequest({ actor: users.admin, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/status`)
    .set('Authorization', setup.token)
    .send({ status: 'investigating', version: 4 });

  assert.equal(response.status, 409);
  assert.equal(
    response.body.message,
    'Resolved incidents must be reopened before their status can change'
  );
  assert.equal(doc.saveCalls.length, 0);
});

test('PATCH /api/v1/incidents/:id/status rejects investigation without an active assignee', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: null,
    status: 'reported',
  });
  const setup = setupRequest({ actor: users.admin, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/status`)
    .set('Authorization', setup.token)
    .send({ status: 'investigating', version: 0 });

  assert.equal(response.status, 409);
  assert.equal(
    response.body.message,
    'An incident must have an active assignee before investigation can start'
  );
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('PATCH /api/v1/incidents/:id/status rejects investigation with an inactive assignee', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.inactive._id,
    status: 'reported',
  });
  const setup = setupRequest({ actor: users.admin, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/status`)
    .set('Authorization', setup.token)
    .send({ status: 'investigating', version: 0 });

  assert.equal(response.status, 409);
  assert.equal(
    response.body.message,
    'An incident must have an active assignee before investigation can start'
  );
  assert.equal(doc.saveCalls.length, 0);
});

test('PATCH /api/v1/incidents/:id/status rejects unauthorized engineers with 403', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    status: 'investigating',
  });
  const setup = setupRequest({ actor: users.other, users, doc });

  const unrelated = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/status`)
    .set('Authorization', setup.token)
    .send({ status: 'monitoring', version: 0 });
  assert.equal(unrelated.status, 403);

  const reporter = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/status`)
    .set('Authorization', authHeaderFor(users.reporter))
    .send({ status: 'monitoring', version: 0 });
  assert.equal(reporter.status, 403);

  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('PATCH /api/v1/incidents/:id/status rejects invalid statuses and versions with 400', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    status: 'investigating',
  });
  const setup = setupRequest({ actor: users.assignee, users, doc });

  const invalidStatus = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/status`)
    .set('Authorization', setup.token)
    .send({ status: 'closed', version: 0 });
  assert.equal(invalidStatus.status, 400);
  assert.ok(invalidStatus.body.errors.some((error) => error.field === 'status'));

  const missingVersion = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/status`)
    .set('Authorization', setup.token)
    .send({ status: 'monitoring' });
  assert.equal(missingVersion.status, 400);
  assert.ok(missingVersion.body.errors.some((error) => error.field === 'version'));

  const extraField = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/status`)
    .set('Authorization', setup.token)
    .send({ status: 'monitoring', version: 0, resolvedBy: users.assignee.id });
  assert.equal(extraField.status, 400);

  assert.equal(setup.tx.sessions.length, 0);
});

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------

function createMonitoringDoc(users, overrides = {}) {
  return createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    status: 'monitoring',
    __v: 3,
    ...overrides,
  });
}

test('POST /api/v1/incidents/:id/resolve resolves a monitoring incident with server-generated fields', async () => {
  const users = createUsers();
  const doc = createMonitoringDoc(users);
  const setup = setupRequest({ actor: users.assignee, users, doc });
  const notes = '  Restarted the failed payment service and corrected the connection pool.  ';

  const response = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/resolve`)
    .set('Authorization', setup.token)
    .send({ resolutionNotes: notes, version: 3 });

  const expectedNotes = notes.trim();

  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Incident resolved successfully');
  const incident = response.body.data.incident;
  assert.equal(incident.status, 'resolved');
  assert.equal(incident.resolutionNotes, expectedNotes);
  assert.equal(incident.version, 4);
  assert.deepEqual(incident.resolvedBy, { id: users.assignee.id, name: 'Priya Sharma' });
  assert.ok(doc.resolvedAt instanceof Date);
  assert.equal(incident.resolvedAt, doc.resolvedAt.toISOString());
  assert.equal(doc.resolvedBy, users.assignee.id);
  assert.equal(doc.resolutionNotes, expectedNotes);
  assert.equal(doc.saveCalls.length, 1);
  assert.equal(doc.saveCalls[0].session, setup.tx.sessions[0]);

  assert.equal(setup.activities.length, 1);
  const { payload, options } = setup.activities[0];
  assert.equal(payload.action, 'resolved');
  assert.equal(payload.message, 'Incident resolved by Priya Sharma.');
  assert.equal(options.session, setup.tx.sessions[0]);
  assert.deepEqual(payload.changes, [
    { field: 'status', previousValue: 'monitoring', newValue: 'resolved' },
    { field: 'resolutionNotes', previousValue: null, newValue: expectedNotes },
    { field: 'resolvedAt', previousValue: null, newValue: doc.resolvedAt.toISOString() },
    { field: 'resolvedBy', previousValue: null, newValue: users.assignee.id },
  ]);
  assert.equal(setup.tx.ended, 1);
});

test('POST /api/v1/incidents/:id/resolve lets an admin resolve any monitoring incident', async () => {
  const users = createUsers();
  const doc = createMonitoringDoc(users);
  const setup = setupRequest({ actor: users.admin, users, doc });

  const response = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/resolve`)
    .set('Authorization', setup.token)
    .send({ resolutionNotes: 'Corrected the connection pool configuration.', version: 3 });

  assert.equal(response.status, 200);
  assert.equal(doc.resolvedBy, users.admin.id);
  assert.deepEqual(response.body.data.incident.resolvedBy, {
    id: users.admin.id,
    name: 'Admin User',
  });
});

test('POST /api/v1/incidents/:id/resolve rejects missing, whitespace-only and excessive notes with 400', async () => {
  const users = createUsers();
  const doc = createMonitoringDoc(users);
  const setup = setupRequest({ actor: users.assignee, users, doc });

  const missing = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/resolve`)
    .set('Authorization', setup.token)
    .send({ version: 3 });
  assert.equal(missing.status, 400);
  assert.ok(missing.body.errors.some((error) => error.field === 'resolutionNotes'));

  const whitespace = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/resolve`)
    .set('Authorization', setup.token)
    .send({ resolutionNotes: '   \n  ', version: 3 });
  assert.equal(whitespace.status, 400);

  const excessive = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/resolve`)
    .set('Authorization', setup.token)
    .send({ resolutionNotes: 'A'.repeat(3001), version: 3 });
  assert.equal(excessive.status, 400);

  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
  assert.equal(setup.tx.sessions.length, 0);
});

test('POST /api/v1/incidents/:id/resolve rejects client-provided resolvedAt and resolvedBy', async () => {
  const users = createUsers();
  const doc = createMonitoringDoc(users);
  const setup = setupRequest({ actor: users.assignee, users, doc });

  const response = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/resolve`)
    .set('Authorization', setup.token)
    .send({
      resolutionNotes: 'Restarted the failed payment service.',
      version: 3,
      resolvedAt: '2020-01-01T00:00:00.000Z',
      resolvedBy: users.admin.id,
    });

  assert.equal(response.status, 400);
  const fields = response.body.errors.map((error) => error.field);
  assert.ok(fields.includes('resolvedAt'));
  assert.ok(fields.includes('resolvedBy'));
  assert.equal(doc.saveCalls.length, 0);
});

test('POST /api/v1/incidents/:id/resolve rejects unauthorized engineers with 403', async () => {
  const users = createUsers();
  const doc = createMonitoringDoc(users);
  const setup = setupRequest({ actor: users.other, users, doc });

  const unrelated = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/resolve`)
    .set('Authorization', setup.token)
    .send({ resolutionNotes: 'Restarted the failed payment service.', version: 3 });
  assert.equal(unrelated.status, 403);

  const reporter = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/resolve`)
    .set('Authorization', authHeaderFor(users.reporter))
    .send({ resolutionNotes: 'Restarted the failed payment service.', version: 3 });
  assert.equal(reporter.status, 403);

  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('POST /api/v1/incidents/:id/resolve rejects already resolved and non-monitoring incidents with 409', async () => {
  const users = createUsers();
  const resolvedDoc = createResolvedDoc(users);
  const resolvedSetup = setupRequest({ actor: users.admin, users, doc: resolvedDoc });

  const alreadyResolved = await request(resolvedSetup.app)
    .post(`${BASE_URL}/${resolvedDoc._id}/resolve`)
    .set('Authorization', resolvedSetup.token)
    .send({ resolutionNotes: 'Trying again.', version: 4 });
  assert.equal(alreadyResolved.status, 409);
  assert.equal(alreadyResolved.body.message, 'Incident is already resolved');
  assert.equal(resolvedDoc.saveCalls.length, 0);
  assert.equal(resolvedSetup.activities.length, 0);

  restoreAll();
  const investigatingDoc = createMonitoringDoc(users, { status: 'investigating' });
  const investigatingSetup = setupRequest({
    actor: users.assignee,
    users,
    doc: investigatingDoc,
  });

  const researching = await request(investigatingSetup.app)
    .post(`${BASE_URL}/${investigatingDoc._id}/resolve`)
    .set('Authorization', investigatingSetup.token)
    .send({ resolutionNotes: 'Restarted the failed payment service.', version: 3 });
  assert.equal(researching.status, 409);
  assert.equal(researching.body.message, 'Only incidents in Monitoring status can be resolved');
  assert.equal(investigatingDoc.saveCalls.length, 0);
});

// ---------------------------------------------------------------------------
// Reopening
// ---------------------------------------------------------------------------

test('POST /api/v1/incidents/:id/reopen reopens a resolved incident and preserves historical resolution data', async () => {
  const users = createUsers();
  const doc = createResolvedDoc(users);
  const previousResolutionNotes = doc.resolutionNotes;
  const previousResolvedAt = doc.resolvedAt.toISOString();
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const response = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({
      reason: '  Payment failures have returned after the initial fix.  ',
      version: 4,
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Incident reopened successfully');
  const incident = response.body.data.incident;
  assert.equal(incident.status, 'investigating');
  assert.equal(incident.resolutionNotes, '');
  assert.equal(incident.resolvedAt, null);
  assert.equal(incident.resolvedBy, null);
  assert.deepEqual(incident.assignedTo, { id: users.assignee.id, name: 'Priya Sharma' });
  assert.equal(incident.version, 5);
  assert.equal(doc.status, 'investigating');
  assert.equal(doc.resolutionNotes, '');
  assert.equal(doc.resolvedAt, null);
  assert.equal(doc.resolvedBy, null);
  assert.equal(doc.saveCalls.length, 1);
  assert.equal(doc.saveCalls[0].session, setup.tx.sessions[0]);

  assert.equal(setup.activities.length, 1);
  const { payload, options } = setup.activities[0];
  assert.equal(payload.action, 'reopened');
  assert.equal(payload.actor, users.reporter.id);
  assert.match(payload.message, /Sai Krishna/);
  assert.match(payload.message, /Payment failures have returned after the initial fix\./);
  assert.deepEqual(payload.changes, [
    { field: 'status', previousValue: 'resolved', newValue: 'investigating' },
    {
      field: 'resolutionNotes',
      previousValue: previousResolutionNotes,
      newValue: '',
    },
    { field: 'resolvedAt', previousValue: previousResolvedAt, newValue: null },
    { field: 'resolvedBy', previousValue: users.reporter.id, newValue: null },
  ]);
  assert.equal(options.session, setup.tx.sessions[0]);
  assert.equal(setup.tx.ended, 1);
});

test('POST /api/v1/incidents/:id/reopen lets the assignee and an admin reopen a resolved incident', async () => {
  const users = createUsers();
  const assigneeDoc = createResolvedDoc(users, { resolvedBy: users.admin._id });
  const assigneeSetup = setupRequest({ actor: users.assignee, users, doc: assigneeDoc });

  const assigneeResponse = await request(assigneeSetup.app)
    .post(`${BASE_URL}/${assigneeDoc._id}/reopen`)
    .set('Authorization', assigneeSetup.token)
    .send({ reason: 'Failures have returned.', version: 4 });
  assert.equal(assigneeResponse.status, 200);
  assert.equal(assigneeDoc.status, 'investigating');

  restoreAll();
  const adminDoc = createResolvedDoc(users);
  const adminSetup = setupRequest({ actor: users.admin, users, doc: adminDoc });

  const adminResponse = await request(adminSetup.app)
    .post(`${BASE_URL}/${adminDoc._id}/reopen`)
    .set('Authorization', adminSetup.token)
    .send({ reason: 'Failures have returned.', version: 4 });
  assert.equal(adminResponse.status, 200);
  assert.equal(adminDoc.status, 'investigating');
});

test('POST /api/v1/incidents/:id/reopen rejects missing, whitespace-only and excessive reasons with 400', async () => {
  const users = createUsers();
  const doc = createResolvedDoc(users);
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const missing = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({ version: 4 });
  assert.equal(missing.status, 400);
  assert.ok(missing.body.errors.some((error) => error.field === 'reason'));

  const whitespace = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({ reason: '   \n ', version: 4 });
  assert.equal(whitespace.status, 400);

  const excessive = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({ reason: 'A'.repeat(501), version: 4 });
  assert.equal(excessive.status, 400);

  const extraField = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({ reason: 'Failures have returned.', version: 4, resolvedBy: users.assignee.id });
  assert.equal(extraField.status, 400);

  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
  assert.equal(setup.tx.sessions.length, 0);
});

test('POST /api/v1/incidents/:id/reopen rejects unauthorized engineers with 403', async () => {
  const users = createUsers();
  const doc = createResolvedDoc(users);
  const setup = setupRequest({ actor: users.other, users, doc });

  const response = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({ reason: 'Failures have returned.', version: 4 });

  assert.equal(response.status, 403);
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
  assert.equal(setup.tx.ended, 1);
});

test('POST /api/v1/incidents/:id/reopen rejects repeated reopening and active incidents with 409', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    status: 'investigating',
  });
  const setup = setupRequest({ actor: users.admin, users, doc });

  const response = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({ reason: 'Failures have returned.', version: 0 });

  assert.equal(response.status, 409);
  assert.equal(response.body.message, 'Only resolved incidents can be reopened');
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('POST /api/v1/incidents/:id/reopen requires a replacement assignee when the former assignee is inactive', async () => {
  const users = createUsers();
  const doc = createResolvedDoc(users, { assignedTo: users.inactive._id });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const response = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({ reason: 'Failures have returned.', version: 4 });

  assert.equal(response.status, 409);
  assert.equal(
    response.body.message,
    'An active assignee is required to reopen this incident. Provide a replacement assignee.'
  );
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
  assert.equal(setup.tx.ended, 1);
});

test('POST /api/v1/incidents/:id/reopen lets a reporter supply a replacement for an inactive assignee and records both activities', async () => {
  const users = createUsers();
  const doc = createResolvedDoc(users, { assignedTo: users.inactive._id });
  const previousResolutionNotes = doc.resolutionNotes;
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const response = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({
      reason: 'Failures have returned.',
      version: 4,
      assignedTo: users.other.id,
    });

  assert.equal(response.status, 200);
  assert.equal(doc.status, 'investigating');
  assert.equal(doc.assignedTo, users.other.id);
  assert.equal(doc.resolutionNotes, '');
  assert.deepEqual(response.body.data.incident.assignedTo, {
    id: users.other.id,
    name: 'Arjun Rao',
  });

  assert.equal(setup.activities.length, 2);
  assert.equal(setup.activities[0].payload.action, 'reopened');
  assert.equal(
    setup.activities[0].payload.changes.find((change) => change.field === 'resolutionNotes')
      .previousValue,
    previousResolutionNotes
  );
  assert.equal(setup.activities[1].payload.action, 'reassigned');
  assert.equal(
    setup.activities[1].payload.message,
    'Incident reassigned from Former Engineer to Arjun Rao.'
  );
  assert.deepEqual(setup.activities[1].payload.changes, [
    {
      field: 'assignedTo',
      previousValue: users.inactive.id,
      newValue: users.other.id,
    },
  ]);
  assert.equal(setup.activities[1].options.session, setup.tx.sessions[0]);
});

test('POST /api/v1/incidents/:id/reopen lets an admin supply a replacement when the incident has no assignee', async () => {
  const users = createUsers();
  const doc = createResolvedDoc(users, { assignedTo: null });
  const setup = setupRequest({ actor: users.admin, users, doc });

  const response = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({
      reason: 'Failures have returned.',
      version: 4,
      assignedTo: users.other.id,
    });

  assert.equal(response.status, 200);
  assert.equal(doc.assignedTo, users.other.id);
  assert.equal(setup.activities.length, 2);
  assert.equal(setup.activities[0].payload.action, 'reopened');
  assert.equal(setup.activities[1].payload.action, 'assigned');
  assert.equal(setup.activities[1].payload.message, 'Incident assigned to Arjun Rao.');
  assert.deepEqual(setup.activities[1].payload.changes, [
    { field: 'assignedTo', previousValue: null, newValue: users.other.id },
  ]);
});

test('POST /api/v1/incidents/:id/reopen rejects an ineligible replacement assignee', async () => {
  const users = createUsers();
  const doc = createResolvedDoc(users, { assignedTo: users.inactive._id });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const missing = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({
      reason: 'Failures have returned.',
      version: 4,
      assignedTo: new mongoose.Types.ObjectId().toString(),
    });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.message, 'Assignee not found');

  const inactive = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({
      reason: 'Failures have returned.',
      version: 4,
      assignedTo: users.inactive.id,
    });
  assert.equal(inactive.status, 400);
  assert.equal(inactive.body.message, 'Assignee must be an active user');

  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('POST /api/v1/incidents/:id/reopen rejects a replacement when the current assignee is active', async () => {
  const users = createUsers();
  const doc = createResolvedDoc(users);
  const setup = setupRequest({ actor: users.admin, users, doc });

  const different = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({
      reason: 'Failures have returned.',
      version: 4,
      assignedTo: users.other.id,
    });
  assert.equal(different.status, 409);
  assert.equal(
    different.body.message,
    'A replacement assignee is only allowed when the current assignee is inactive'
  );
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);

  const same = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/reopen`)
    .set('Authorization', setup.token)
    .send({
      reason: 'Failures have returned.',
      version: 4,
      assignedTo: users.assignee.id,
    });
  assert.equal(same.status, 200);
  assert.equal(doc.assignedTo, users.assignee._id);
  assert.equal(setup.activities.length, 1);
  assert.equal(setup.activities[0].payload.action, 'reopened');
});
