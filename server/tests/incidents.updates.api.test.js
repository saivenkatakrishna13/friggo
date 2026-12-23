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

test('PATCH /api/v1/incidents/:id lets the reporter update editable fields and records only changed fields', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    title: 'Payment gateway failure',
    affectedService: 'Payment Gateway',
    __v: 2,
  });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}`)
    .set('Authorization', setup.token)
    .send({
      title: 'Payment gateway outage across checkout',
      affectedService: 'Checkout API',
      version: 2,
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Incident updated successfully');
  assert.equal(response.body.data.incident.title, 'Payment gateway outage across checkout');
  assert.equal(response.body.data.incident.affectedService, 'Checkout API');
  assert.equal(response.body.data.incident.version, 3);
  assert.equal(doc.saveCalls.length, 1);
  assert.equal(doc.saveCalls[0].session, setup.tx.sessions[0]);

  assert.equal(setup.activities.length, 1);
  const { payload, options } = setup.activities[0];
  assert.equal(payload.action, 'incident_updated');
  assert.equal(payload.actor, users.reporter.id);
  assert.deepEqual(payload.changes, [
    {
      field: 'title',
      previousValue: 'Payment gateway failure',
      newValue: 'Payment gateway outage across checkout',
    },
    {
      field: 'affectedService',
      previousValue: 'Payment Gateway',
      newValue: 'Checkout API',
    },
  ]);
  assert.equal(options.session, setup.tx.sessions[0]);
  assert.equal(setup.tx.ended, 1);
});

test('PATCH /api/v1/incidents/:id lets the assignee update an incident', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    __v: 0,
  });
  const setup = setupRequest({ actor: users.assignee, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}`)
    .set('Authorization', setup.token)
    .send({ category: 'network', version: 0 });

  assert.equal(response.status, 200);
  assert.equal(doc.category, 'network');
  assert.equal(setup.activities.length, 1);
  assert.deepEqual(setup.activities[0].payload.changes, [
    { field: 'category', previousValue: 'application', newValue: 'network' },
  ]);
});

test('PATCH /api/v1/incidents/:id lets an admin update any active incident', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
  });
  const setup = setupRequest({ actor: users.admin, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}`)
    .set('Authorization', setup.token)
    .send({ description: 'Customers cannot complete checkout across all regions.', version: 0 });

  assert.equal(response.status, 200);
  assert.equal(doc.description, 'Customers cannot complete checkout across all regions.');
});

test('PATCH /api/v1/incidents/:id rejects an unrelated engineer with 403', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
  });
  const setup = setupRequest({ actor: users.other, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}`)
    .set('Authorization', setup.token)
    .send({ title: 'Unauthorized change attempt', version: 0 });

  assert.equal(response.status, 403);
  assert.equal(response.body.success, false);
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
  assert.equal(setup.tx.ended, 1);
});

test('PATCH /api/v1/incidents/:id rejects immutable fields, resolution fields and MongoDB operators', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({ reportedBy: users.reporter._id });
  const setup = setupRequest({ actor: users.reporter, users, doc });
  const forbiddenFields = [
    'priority',
    'status',
    'assignedTo',
    'resolutionNotes',
    'resolvedAt',
    'resolvedBy',
    'reportedBy',
    'incidentNumber',
    '$set',
  ];

  for (const field of forbiddenFields) {
    const response = await request(setup.app)
      .patch(`${BASE_URL}/${doc._id}`)
      .set('Authorization', setup.token)
      .send({ title: 'Payment gateway outage', version: 0, [field]: 'value' });

    assert.equal(response.status, 400, `Expected ${field} to be rejected`);
    assert.ok(response.body.errors.some((error) => error.field === field));
  }

  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
  assert.equal(setup.tx.sessions.length, 0);
});

test('PATCH /api/v1/incidents/:id rejects an empty update payload with 400', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({ reportedBy: users.reporter._id });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}`)
    .set('Authorization', setup.token)
    .send({ version: 0 });

  assert.equal(response.status, 400);
  assert.equal(response.body.message, 'Validation failed');
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.tx.sessions.length, 0);
});

test('PATCH /api/v1/incidents/:id skips activity when submitted values are identical', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    title: 'Payment gateway failure',
    affectedService: 'Payment Gateway',
  });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}`)
    .set('Authorization', setup.token)
    .send({ title: 'Payment gateway failure', affectedService: 'Payment Gateway', version: 0 });

  assert.equal(response.status, 200);
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
  assert.equal(response.body.data.incident.version, 0);
});

test('PATCH /api/v1/incidents/:id rejects updates to a resolved incident with 409', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    status: 'resolved',
    resolutionNotes: 'Restarted the failed payment service.',
    resolvedAt: new Date('2026-01-06T00:00:00.000Z'),
    resolvedBy: users.reporter._id,
  });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}`)
    .set('Authorization', setup.token)
    .send({ title: 'Payment gateway outage across checkout', version: 0 });

  assert.equal(response.status, 409);
  assert.equal(
    response.body.message,
    'Resolved incidents cannot be modified until they are reopened'
  );
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('PATCH /api/v1/incidents/:id/assignee lets the reporter assign an unassigned incident', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: null,
    __v: 0,
  });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: users.assignee.id, version: 0 });

  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Incident assignment updated successfully');
  assert.deepEqual(response.body.data.incident.assignedTo, {
    id: users.assignee.id,
    name: 'Priya Sharma',
  });
  assert.equal(doc.saveCalls.length, 1);
  assert.equal(doc.saveCalls[0].session, setup.tx.sessions[0]);
  assert.equal(doc.assignedTo, users.assignee.id);

  assert.equal(setup.activities.length, 1);
  const { payload, options } = setup.activities[0];
  assert.equal(payload.action, 'assigned');
  assert.equal(payload.message, 'Incident assigned to Priya Sharma.');
  assert.deepEqual(payload.changes, [
    { field: 'assignedTo', previousValue: null, newValue: users.assignee.id },
  ]);
  assert.equal(options.session, setup.tx.sessions[0]);
});

test('PATCH /api/v1/incidents/:id/assignee lets an engineer claim an unassigned incident', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: null,
  });
  const setup = setupRequest({ actor: users.other, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: users.other.id, version: 0 });

  assert.equal(response.status, 200);
  assert.equal(doc.assignedTo, users.other.id);
  assert.equal(setup.activities[0].payload.action, 'assigned');
  assert.equal(setup.activities[0].payload.message, 'Incident assigned to Arjun Rao.');
});

test('PATCH /api/v1/incidents/:id/assignee lets the reporter reassign to another engineer', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    __v: 1,
  });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: users.other.id, version: 1 });

  assert.equal(response.status, 200);
  assert.equal(doc.assignedTo, users.other.id);
  assert.equal(setup.activities.length, 1);
  const { payload } = setup.activities[0];
  assert.equal(payload.action, 'reassigned');
  assert.equal(payload.message, 'Incident reassigned from Priya Sharma to Arjun Rao.');
  assert.deepEqual(payload.changes, [
    {
      field: 'assignedTo',
      previousValue: users.assignee.id,
      newValue: users.other.id,
    },
  ]);
});

test('PATCH /api/v1/incidents/:id/assignee lets an admin reassign and unassign', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
  });
  const setup = setupRequest({ actor: users.admin, users, doc });

  const unassignResponse = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: null, version: 0 });

  assert.equal(unassignResponse.status, 200);
  assert.equal(doc.assignedTo, null);
  assert.equal(setup.activities[0].payload.action, 'unassigned');
  assert.equal(setup.activities[0].payload.message, 'Incident unassigned from Priya Sharma.');
  assert.deepEqual(setup.activities[0].payload.changes, [
    { field: 'assignedTo', previousValue: users.assignee.id, newValue: null },
  ]);

  const reassignResponse = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: users.other.id, version: 1 });

  assert.equal(reassignResponse.status, 200);
  assert.equal(doc.assignedTo, users.other.id);
  assert.equal(setup.activities[1].payload.action, 'assigned');
});

test('PATCH /api/v1/incidents/:id/assignee lets the assignee unassign themselves', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
  });
  const setup = setupRequest({ actor: users.assignee, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: null, version: 0 });

  assert.equal(response.status, 200);
  assert.equal(doc.assignedTo, null);
  assert.equal(setup.activities[0].payload.action, 'unassigned');
});

test('PATCH /api/v1/incidents/:id/assignee rejects unauthorized takeover attempts with 403', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
  });
  const setup = setupRequest({ actor: users.other, users, doc });

  const takeoverResponse = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: users.other.id, version: 0 });
  const unassignOtherResponse = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: null, version: 0 });

  assert.equal(takeoverResponse.status, 403);
  assert.equal(unassignOtherResponse.status, 403);
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('PATCH /api/v1/incidents/:id/assignee rejects duplicate and empty assignment changes with 409', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
  });
  const setup = setupRequest({ actor: users.admin, users, doc });

  const duplicate = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: users.assignee.id, version: 0 });

  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.message, 'Incident is already assigned to that engineer');

  doc.assignedTo = null;
  const alreadyUnassigned = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: null, version: 0 });

  assert.equal(alreadyUnassigned.status, 409);
  assert.equal(alreadyUnassigned.body.message, 'Incident is not assigned to any engineer');
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('PATCH /api/v1/incidents/:id/assignee rejects inactive, missing and non-engineer assignees', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: null,
  });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const inactiveResponse = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: users.inactive.id, version: 0 });
  assert.equal(inactiveResponse.status, 400);
  assert.equal(inactiveResponse.body.message, 'Assignee must be an active user');

  const missingResponse = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: new mongoose.Types.ObjectId().toString(), version: 0 });
  assert.equal(missingResponse.status, 404);
  assert.equal(missingResponse.body.message, 'Assignee not found');

  const adminResponse = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: users.admin.id, version: 0 });
  assert.equal(adminResponse.status, 400);
  assert.equal(adminResponse.body.message, 'Assignee must have the engineer role');

  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('PATCH /api/v1/incidents/:id/assignee rejects changes to resolved incidents and invalid identifiers', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: null,
    status: 'resolved',
    resolutionNotes: 'Restarted the failed payment service.',
    resolvedAt: new Date('2026-01-06T00:00:00.000Z'),
    resolvedBy: users.reporter._id,
  });
  const setup = setupRequest({ actor: users.admin, users, doc });

  const resolvedResponse = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: users.assignee.id, version: 0 });
  assert.equal(resolvedResponse.status, 409);
  assert.equal(doc.saveCalls.length, 0);

  const invalidResponse = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: 'not-an-id', version: 0 });
  assert.equal(invalidResponse.status, 400);
  assert.ok(invalidResponse.body.errors.some((error) => error.field === 'assignedTo'));
});

test('PATCH /api/v1/incidents/:id/priority lets the reporter change priority and records priority_changed', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    priority: 'P3',
    __v: 1,
  });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/priority`)
    .set('Authorization', setup.token)
    .send({ priority: 'P1', version: 1 });

  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Incident priority updated successfully');
  assert.equal(response.body.data.incident.priority, 'P1');
  assert.equal(doc.priority, 'P1');
  assert.equal(doc.saveCalls.length, 1);

  assert.equal(setup.activities.length, 1);
  const { payload, options } = setup.activities[0];
  assert.equal(payload.action, 'priority_changed');
  assert.equal(payload.message, 'Priority changed from P3 to P1.');
  assert.deepEqual(payload.changes, [{ field: 'priority', previousValue: 'P3', newValue: 'P1' }]);
  assert.equal(options.session, setup.tx.sessions[0]);
});

test('PATCH /api/v1/incidents/:id/priority lets the assignee change priority', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    priority: 'P3',
  });
  const setup = setupRequest({ actor: users.assignee, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/priority`)
    .set('Authorization', setup.token)
    .send({ priority: 'P2', version: 0 });

  assert.equal(response.status, 200);
  assert.equal(doc.priority, 'P2');
});

test('PATCH /api/v1/incidents/:id/priority rejects invalid priorities and duplicate values', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    priority: 'P3',
  });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const invalid = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/priority`)
    .set('Authorization', setup.token)
    .send({ priority: 'P5', version: 0 });
  assert.equal(invalid.status, 400);
  assert.ok(invalid.body.errors.some((error) => error.field === 'priority'));

  const duplicate = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/priority`)
    .set('Authorization', setup.token)
    .send({ priority: 'P3', version: 0 });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.message, 'Incident already has priority P3');
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('PATCH /api/v1/incidents/:id/priority rejects unauthorized engineers and resolved incidents', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    priority: 'P3',
  });
  const unauthorized = setupRequest({ actor: users.other, users, doc });

  const forbidden = await request(unauthorized.app)
    .patch(`${BASE_URL}/${doc._id}/priority`)
    .set('Authorization', unauthorized.token)
    .send({ priority: 'P1', version: 0 });
  assert.equal(forbidden.status, 403);
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(unauthorized.activities.length, 0);

  restoreAll();
  const resolvedUsers = createUsers();
  const resolvedDoc = createFakeIncidentDoc({
    reportedBy: resolvedUsers.reporter._id,
    priority: 'P3',
    status: 'resolved',
    resolutionNotes: 'Restarted the failed payment service.',
    resolvedAt: new Date('2026-01-06T00:00:00.000Z'),
    resolvedBy: resolvedUsers.reporter._id,
  });
  const resolvedSetup = setupRequest({
    actor: resolvedUsers.reporter,
    users: resolvedUsers.all,
    doc: resolvedDoc,
  });

  const resolved = await request(resolvedSetup.app)
    .patch(`${BASE_URL}/${resolvedDoc._id}/priority`)
    .set('Authorization', resolvedSetup.token)
    .send({ priority: 'P1', version: 0 });
  assert.equal(resolved.status, 409);
  assert.equal(
    resolved.body.message,
    'Resolved incidents cannot be modified until they are reopened'
  );
  assert.equal(resolvedDoc.saveCalls.length, 0);
});
