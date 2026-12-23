import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/incidentflow_test';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.JWT_EXPIRES_IN = '1h';

const {
  Counter,
  Incident,
  IncidentActivity,
  authHeaderFor,
  createDetailFromDoc,
  createFakeIncidentDoc,
  createFakeUser,
  createQuery,
  createTestApp,
  generateAccessToken,
  mongoose,
  request,
  restoreAll,
  stubActivityCreate,
  stubMethod,
  stubTransactionSession,
  stubUserLookup,
} = await import('./incidentTestUtils.js');
const { generateIncidentNumber } = await import('../src/utils/incidentNumber.js');

const BASE_URL = '/api/v1/incidents';
const CONFLICT_MESSAGE = 'This incident has been updated by another user. Refresh and try again.';

afterEach(() => {
  restoreAll();
});

function createUsers() {
  const reporter = createFakeUser({ name: 'Sai Krishna', email: 'sai@example.com' });
  const assignee = createFakeUser({ name: 'Priya Sharma', email: 'priya@example.com' });
  return { reporter, assignee, all: [reporter, assignee] };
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

test('stale versions return HTTP 409 for incident updates', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    __v: 2,
  });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}`)
    .set('Authorization', setup.token)
    .send({ title: 'Payment gateway outage across checkout', version: 1 });

  assert.equal(response.status, 409);
  assert.deepEqual(response.body, {
    success: false,
    message: CONFLICT_MESSAGE,
    errors: [],
  });
  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
  assert.equal(setup.tx.ended, 1);
});

test('stale versions return HTTP 409 for resolution and assignment changes', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    assignedTo: users.assignee._id,
    status: 'monitoring',
    __v: 3,
  });
  const setup = setupRequest({ actor: users.assignee, users, doc });

  const resolveResponse = await request(setup.app)
    .post(`${BASE_URL}/${doc._id}/resolve`)
    .set('Authorization', setup.token)
    .send({ resolutionNotes: 'Restarted the failed payment service.', version: 2 });
  assert.equal(resolveResponse.status, 409);
  assert.equal(resolveResponse.body.message, CONFLICT_MESSAGE);

  const assignResponse = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/assignee`)
    .set('Authorization', setup.token)
    .send({ assignedTo: null, version: 1 });
  assert.equal(assignResponse.status, 409);
  assert.equal(assignResponse.body.message, CONFLICT_MESSAGE);

  assert.equal(doc.saveCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('Mongoose VersionError during save returns HTTP 409 without duplicating history', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    priority: 'P3',
    __v: 0,
    async save() {
      const error = new Error('No matching document found for id');
      error.name = 'VersionError';
      throw error;
    },
  });
  const setup = setupRequest({ actor: users.reporter, users, doc });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/priority`)
    .set('Authorization', setup.token)
    .send({ priority: 'P1', version: 0 });

  assert.equal(response.status, 409);
  assert.equal(response.body.message, CONFLICT_MESSAGE);
  assert.equal(setup.activities.length, 0);
  assert.equal(setup.tx.ended, 1);
  assert.ok(!JSON.stringify(response.body).includes('No matching document'));
});

test('activity creation failure aborts the operation and returns a sanitized 500', async () => {
  const users = createUsers();
  const doc = createFakeIncidentDoc({
    reportedBy: users.reporter._id,
    priority: 'P3',
    __v: 0,
  });
  const setup = setupRequest({ actor: users.reporter, users, doc });
  const createCalls = stubMethod(IncidentActivity, 'create', async () => {
    throw new Error('activity write failed: secret internal detail');
  });

  const response = await request(setup.app)
    .patch(`${BASE_URL}/${doc._id}/priority`)
    .set('Authorization', setup.token)
    .send({ priority: 'P1', version: 0 });

  assert.equal(response.status, 500);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Internal server error',
    errors: [],
  });
  assert.ok(!JSON.stringify(response.body).includes('secret internal detail'));
  assert.ok(!JSON.stringify(response.body).includes('stack'));
  assert.equal(doc.saveCalls.length, 1);
  assert.equal(doc.saveCalls[0].session, setup.tx.sessions[0]);
  assert.equal(createCalls.length, 1);
  assert.equal(setup.tx.begun, 1);
  assert.equal(setup.tx.ended, 1);
  assert.equal(setup.activities.length, 0);
});

test('transaction failure does not fall back to non-transactional writes', async () => {
  const actor = createFakeUser({ name: 'Sai Krishna' });
  stubUserLookup([actor]);
  stubMethod(mongoose, 'startSession', async () => {
    throw new Error('Transaction numbers are only allowed on a replica set member or mongos');
  });
  const createCalls = stubMethod(Incident, 'create', async () => {
    throw new Error('Incident.create must not be called when a transaction cannot start');
  });

  const response = await request(createTestApp())
    .post(BASE_URL)
    .set('Authorization', `Bearer ${generateAccessToken(actor.id)}`)
    .send({
      title: 'Payment gateway failure',
      description:
        'Customers cannot complete checkout because the payment service is returning errors.',
      category: 'application',
      affectedService: 'Payment Gateway',
    });

  assert.equal(response.status, 500);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Internal server error',
    errors: [],
  });
  assert.equal(createCalls.length, 0);
  assert.ok(!JSON.stringify(response.body).includes('replica set'));
});

test('incident number generation issues distinct numbers under concurrent calls', async () => {
  let seq = 0;
  const calls = stubMethod(Counter, 'findOneAndUpdate', () => {
    seq += 1;
    const issued = seq;
    return createQuery(() => ({ _id: 'incident', seq: issued }));
  });

  const results = await Promise.all([
    generateIncidentNumber(),
    generateIncidentNumber(),
    generateIncidentNumber(),
  ]);

  assert.deepEqual(results, ['INC-0001', 'INC-0002', 'INC-0003']);
  assert.equal(new Set(results).size, 3);
  assert.equal(calls.length, 3);

  for (const call of calls) {
    assert.deepEqual(call[0], { _id: 'incident' });
    assert.deepEqual(call[1], { $inc: { seq: 1 } });
    assert.equal(call[2].upsert, true);
    assert.equal(call[2].new, true);
  }
});
