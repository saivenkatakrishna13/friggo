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
  stubCounter,
  stubMethod,
  stubTransactionSession,
  stubUserLookup,
} = await import('./incidentTestUtils.js');

const VALID_CREATE = {
  title: 'Payment gateway failure',
  description:
    'Customers cannot complete checkout because the payment service is returning errors.',
  category: 'application',
  affectedService: 'Payment Gateway',
};

const BASE_URL = '/api/v1/incidents';

afterEach(() => {
  restoreAll();
});

function setupCreateTest() {
  const reporter = createFakeUser({ name: 'Sai Krishna', email: 'sai@example.com' });
  const assignee = createFakeUser({ name: 'Priya Sharma', email: 'priya@example.com' });
  const admin = createFakeUser({ name: 'Admin User', role: 'admin', email: 'admin@example.com' });
  const inactive = createFakeUser({
    name: 'Former Engineer',
    isActive: false,
    email: 'former@example.com',
  });
  const users = [reporter, assignee, admin, inactive];
  const lookup = (id) => users.find((user) => String(user._id) === id) ?? null;

  stubUserLookup(users);
  const tx = stubTransactionSession();
  const activities = stubActivityCreate();
  const counter = stubCounter(1);
  let doc = null;
  const createCalls = stubMethod(Incident, 'create', async (documents, options) => {
    const payload = documents[0];
    doc = createFakeIncidentDoc({
      ...payload,
      _id: new mongoose.Types.ObjectId(),
      incidentNumber: payload.incidentNumber,
      __v: 0,
    });
    createCalls.lastPayload = payload;
    createCalls.lastOptions = options;
    return [doc];
  });
  stubMethod(Incident, 'findById', () =>
    createQuery((state) => (doc && state.lean ? createDetailFromDoc(doc, lookup) : doc))
  );

  return {
    app: createTestApp(),
    reporter,
    assignee,
    admin,
    inactive,
    users,
    lookup,
    tx,
    activities,
    counter,
    createCalls,
    getDoc: () => doc,
    token: authHeaderFor(reporter),
  };
}

test('POST /api/v1/incidents creates an incident with 201 and a safe response', async () => {
  const setup = setupCreateTest();
  const response = await request(setup.app)
    .post(BASE_URL)
    .set('Authorization', setup.token)
    .send(VALID_CREATE);

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, 'Incident created successfully');
  assert.deepEqual(Object.keys(response.body.data), ['incident']);

  const incident = response.body.data.incident;
  assert.deepEqual(Object.keys(incident).sort(), [
    'affectedService',
    'assignedTo',
    'category',
    'createdAt',
    'description',
    'id',
    'incidentNumber',
    'priority',
    'reportedBy',
    'resolutionNotes',
    'resolvedAt',
    'resolvedBy',
    'status',
    'title',
    'updatedAt',
    'version',
  ]);
  assert.equal(incident.incidentNumber, 'INC-0001');
  assert.equal(incident.title, VALID_CREATE.title);
  assert.equal(incident.description, VALID_CREATE.description);
  assert.equal(incident.priority, 'P3');
  assert.equal(incident.status, 'reported');
  assert.equal(incident.category, 'application');
  assert.equal(incident.affectedService, 'Payment Gateway');
  assert.deepEqual(incident.reportedBy, {
    id: setup.reporter.id,
    name: 'Sai Krishna',
  });
  assert.equal(incident.assignedTo, null);
  assert.equal(incident.resolutionNotes, '');
  assert.equal(incident.resolvedAt, null);
  assert.equal(incident.resolvedBy, null);
  assert.equal(incident.version, 0);
  assert.match(incident.createdAt, /^\d{4}-\d{2}-\d{2}T/);

  assert.equal(setup.createCalls.lastPayload.reportedBy, setup.reporter.id);
  assert.equal(setup.createCalls.lastPayload.status, 'reported');
  assert.equal(setup.createCalls.lastPayload.incidentNumber, 'INC-0001');
  assert.equal(setup.counter.calls[0][2].upsert, true);
  assert.equal(setup.counter.calls[0][2].session, setup.tx.sessions[0]);
  assert.equal(setup.createCalls.lastOptions.session, setup.tx.sessions[0]);

  assert.equal(setup.activities.length, 1);
  assert.equal(setup.activities[0].payload.action, 'incident_created');
  assert.equal(setup.activities[0].payload.actor, setup.reporter.id);
  assert.equal(setup.activities[0].options.session, setup.tx.sessions[0]);

  assert.equal(setup.tx.begun, 1);
  assert.equal(setup.tx.ended, 1);

  const text = JSON.stringify(response.body);
  assert.ok(!text.includes('passwordHash'));
  assert.ok(!text.includes('__v'));
  assert.ok(!text.includes('$__'));
});

test('POST /api/v1/incidents applies default priority P3 and reported status', async () => {
  const setup = setupCreateTest();
  const response = await request(setup.app)
    .post(BASE_URL)
    .set('Authorization', setup.token)
    .send(VALID_CREATE);

  assert.equal(response.status, 201);
  assert.equal(response.body.data.incident.priority, 'P3');
  assert.equal(response.body.data.incident.status, 'reported');
  assert.equal(setup.createCalls.lastPayload.priority, 'P3');
  assert.equal(setup.createCalls.lastPayload.assignedTo, null);
});

test('POST /api/v1/incidents records an initial assignment activity when assignedTo is supplied', async () => {
  const setup = setupCreateTest();
  const response = await request(setup.app)
    .post(BASE_URL)
    .set('Authorization', setup.token)
    .send({ ...VALID_CREATE, priority: 'P1', assignedTo: setup.assignee.id });

  assert.equal(response.status, 201);
  assert.deepEqual(response.body.data.incident.assignedTo, {
    id: setup.assignee.id,
    name: 'Priya Sharma',
  });
  assert.equal(response.body.data.incident.priority, 'P1');
  assert.equal(setup.activities.length, 2);
  assert.equal(setup.activities[0].payload.action, 'incident_created');
  assert.equal(setup.activities[1].payload.action, 'assigned');
  assert.deepEqual(setup.activities[1].payload.changes, [
    { field: 'assignedTo', previousValue: null, newValue: setup.assignee.id },
  ]);
  assert.match(setup.activities[1].payload.message, /Priya Sharma/);
  assert.equal(setup.activities[1].options.session, setup.tx.sessions[0]);
});

test('POST /api/v1/incidents rejects an unauthenticated request with 401', async () => {
  const setup = setupCreateTest();
  const response = await request(setup.app).post(BASE_URL).send(VALID_CREATE);

  assert.equal(response.status, 401);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Authentication required',
    errors: [],
  });
  assert.equal(setup.createCalls.length, 0);
  assert.equal(setup.tx.sessions.length, 0);
});

test('POST /api/v1/incidents rejects invalid title, description, category and priority with 400', async () => {
  const setup = setupCreateTest();
  const invalidBodies = [
    [{ ...VALID_CREATE, title: 'Fix!' }, 'title'],
    [{ ...VALID_CREATE, description: 'Too short' }, 'description'],
    [{ ...VALID_CREATE, category: 'frontend' }, 'category'],
    [{ ...VALID_CREATE, priority: 'P5' }, 'priority'],
    [{ ...VALID_CREATE, affectedService: '   ' }, 'affectedService'],
  ];

  for (const [body, field] of invalidBodies) {
    const response = await request(setup.app)
      .post(BASE_URL)
      .set('Authorization', setup.token)
      .send(body);

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, 'Validation failed');
    assert.ok(response.body.errors.some((error) => error.field === field));
  }

  assert.equal(setup.createCalls.length, 0);
  assert.equal(setup.tx.sessions.length, 0);
});

test('POST /api/v1/incidents rejects missing required fields with 400', async () => {
  const setup = setupCreateTest();
  const response = await request(setup.app)
    .post(BASE_URL)
    .set('Authorization', setup.token)
    .send({});

  assert.equal(response.status, 400);
  const fields = response.body.errors.map((error) => error.field);
  for (const field of ['title', 'description', 'category', 'affectedService']) {
    assert.ok(fields.includes(field));
  }
  assert.equal(setup.createCalls.length, 0);
});

test('POST /api/v1/incidents rejects an invalid assignee identifier with 400', async () => {
  const setup = setupCreateTest();
  const response = await request(setup.app)
    .post(BASE_URL)
    .set('Authorization', setup.token)
    .send({ ...VALID_CREATE, assignedTo: 'not-an-object-id' });

  assert.equal(response.status, 400);
  assert.ok(response.body.errors.some((error) => error.field === 'assignedTo'));
  assert.equal(setup.createCalls.length, 0);
});

test('POST /api/v1/incidents rejects a nonexistent assignee with 404', async () => {
  const setup = setupCreateTest();
  const response = await request(setup.app)
    .post(BASE_URL)
    .set('Authorization', setup.token)
    .send({ ...VALID_CREATE, assignedTo: new mongoose.Types.ObjectId().toString() });

  assert.equal(response.status, 404);
  assert.equal(response.body.message, 'Assignee not found');
  assert.equal(setup.createCalls.length, 0);
  assert.equal(setup.activities.length, 0);
  assert.equal(setup.tx.ended, 1);
});

test('POST /api/v1/incidents rejects an inactive assignee with 400', async () => {
  const setup = setupCreateTest();
  const response = await request(setup.app)
    .post(BASE_URL)
    .set('Authorization', setup.token)
    .send({ ...VALID_CREATE, assignedTo: setup.inactive.id });

  assert.equal(response.status, 400);
  assert.equal(response.body.message, 'Assignee must be an active user');
  assert.equal(setup.createCalls.length, 0);
  assert.equal(setup.tx.ended, 1);
});

test('POST /api/v1/incidents rejects an assignee without the engineer role with 400', async () => {
  const setup = setupCreateTest();
  const response = await request(setup.app)
    .post(BASE_URL)
    .set('Authorization', setup.token)
    .send({ ...VALID_CREATE, assignedTo: setup.admin.id });

  assert.equal(response.status, 400);
  assert.equal(response.body.message, 'Assignee must have the engineer role');
  assert.equal(setup.createCalls.length, 0);
});

test('POST /api/v1/incidents rejects client-supplied reportedBy and status with 400', async () => {
  const setup = setupCreateTest();

  for (const field of ['reportedBy', 'status', 'incidentNumber', 'resolvedAt', 'resolvedBy']) {
    const response = await request(setup.app)
      .post(BASE_URL)
      .set('Authorization', setup.token)
      .send({ ...VALID_CREATE, [field]: 'client-value' });

    assert.equal(response.status, 400, `Expected ${field} to be rejected`);
    assert.deepEqual(response.body.errors, [{ field, message: 'Unknown field is not allowed' }]);
  }

  assert.equal(setup.createCalls.length, 0);
});

test('POST /api/v1/incidents rejects MongoDB operators in the body with 400', async () => {
  const setup = setupCreateTest();
  const response = await request(setup.app)
    .post(BASE_URL)
    .set('Authorization', setup.token)
    .send({ ...VALID_CREATE, $set: { status: 'resolved' } });

  assert.equal(response.status, 400);
  assert.ok(response.body.errors.some((error) => error.field === '$set'));
  assert.equal(setup.createCalls.length, 0);
});

test('GET /api/v1/incidents/:id returns complete incident details with safe users', async () => {
  const reporter = createFakeUser({ name: 'Sai Krishna' });
  const assignee = createFakeUser({ name: 'Priya Sharma' });
  const resolver = createFakeUser({ name: 'Admin User', role: 'admin' });
  const users = [reporter, assignee, resolver];
  stubUserLookup(users);
  const lookup = (id) => users.find((user) => String(user._id) === id) ?? null;
  const doc = createFakeIncidentDoc({
    incidentNumber: 'INC-0042',
    reportedBy: reporter._id,
    assignedTo: assignee._id,
    status: 'resolved',
    priority: 'P1',
    resolutionNotes: 'Restarted the failed payment service.',
    resolvedAt: new Date('2026-01-06T10:00:00.000Z'),
    resolvedBy: resolver._id,
    __v: 4,
  });
  stubMethod(Incident, 'findById', () =>
    createQuery((state) => (state.lean ? createDetailFromDoc(doc, lookup) : doc))
  );

  const response = await request(createTestApp())
    .get(`${BASE_URL}/${doc._id}`)
    .set('Authorization', authHeaderFor(reporter));

  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Incident retrieved successfully');
  const incident = response.body.data.incident;
  assert.equal(incident.id, doc._id.toString());
  assert.equal(incident.incidentNumber, 'INC-0042');
  assert.deepEqual(incident.reportedBy, { id: reporter.id, name: 'Sai Krishna' });
  assert.deepEqual(incident.assignedTo, { id: assignee.id, name: 'Priya Sharma' });
  assert.deepEqual(incident.resolvedBy, { id: resolver.id, name: 'Admin User' });
  assert.equal(incident.resolutionNotes, 'Restarted the failed payment service.');
  assert.equal(incident.resolvedAt, '2026-01-06T10:00:00.000Z');
  assert.equal(incident.version, 4);
  assert.equal(incident.status, 'resolved');
  assert.equal(incident.priority, 'P1');
  assert.ok(!JSON.stringify(response.body).includes('passwordHash'));
  assert.ok(!JSON.stringify(response.body).includes('__v'));
});

test('GET /api/v1/incidents/:id handles null assignee, null resolver and missing historical user references', async () => {
  const reporter = createFakeUser({ name: 'Sai Krishna' });
  stubUserLookup([reporter]);
  const doc = createFakeIncidentDoc({
    reportedBy: new mongoose.Types.ObjectId(),
    assignedTo: null,
    resolvedBy: null,
  });
  stubMethod(Incident, 'findById', () =>
    createQuery((state) => (state.lean ? createDetailFromDoc(doc, () => null) : doc))
  );

  const response = await request(createTestApp())
    .get(`${BASE_URL}/${doc._id}`)
    .set('Authorization', authHeaderFor(reporter));

  assert.equal(response.status, 200);
  const incident = response.body.data.incident;
  assert.equal(incident.reportedBy, null);
  assert.equal(incident.assignedTo, null);
  assert.equal(incident.resolvedBy, null);
  assert.equal(incident.resolvedAt, null);
});

test('GET /api/v1/incidents/:id rejects a malformed identifier with 400', async () => {
  const actor = createFakeUser();
  stubUserLookup([actor]);
  const findCalls = stubMethod(Incident, 'findById', async () => {
    throw new Error('findById must not be called for a malformed id');
  });

  const response = await request(createTestApp())
    .get(`${BASE_URL}/not-an-object-id`)
    .set('Authorization', authHeaderFor(actor));

  assert.equal(response.status, 400);
  assert.deepEqual(response.body.errors, [
    { field: 'id', message: 'Identifier must be a valid MongoDB ObjectId' },
  ]);
  assert.equal(findCalls.length, 0);
});

test('GET /api/v1/incidents/:id returns 404 for a valid but nonexistent identifier', async () => {
  const actor = createFakeUser();
  stubUserLookup([actor]);
  stubMethod(Incident, 'findById', () => createQuery((state) => (state.lean ? null : null)));

  const response = await request(createTestApp())
    .get(`${BASE_URL}/${new mongoose.Types.ObjectId()}`)
    .set('Authorization', authHeaderFor(actor));

  assert.equal(response.status, 404);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Incident not found',
    errors: [],
  });
});

test('GET /api/v1/incidents/:id rejects an unauthenticated request with 401', async () => {
  const actor = createFakeUser();
  const lookup = stubUserLookup([actor]);
  const findCalls = stubMethod(Incident, 'findById', async () => {
    throw new Error('findById must not be called without authentication');
  });

  const response = await request(createTestApp()).get(
    `${BASE_URL}/${new mongoose.Types.ObjectId()}`
  );

  assert.equal(response.status, 401);
  assert.equal(response.body.message, 'Authentication required');
  assert.equal(lookup.calls.length, 0);
  assert.equal(findCalls.length, 0);
});

function setupListTest({ totalItems = 0, items = [] } = {}) {
  const actor = createFakeUser({ name: 'Sai Krishna' });
  stubUserLookup([actor]);
  const countStub = stubMethod(Incident, 'countDocuments', async () => totalItems);
  let capturedFilter = null;
  let capturedState = null;
  const findCalls = stubMethod(Incident, 'find', (filter) => {
    capturedFilter = filter;
    return createQuery((state) => {
      capturedState = state;
      return items;
    });
  });

  return {
    app: createTestApp(),
    token: authHeaderFor(actor),
    actor,
    countStub,
    findCalls,
    getFilter: () => capturedFilter,
    getState: () => capturedState,
  };
}

test('GET /api/v1/incidents returns an empty list with default pagination', async () => {
  const setup = setupListTest({ totalItems: 0, items: [] });
  const response = await request(setup.app).get(BASE_URL).set('Authorization', setup.token);

  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Incidents retrieved successfully');
  assert.deepEqual(response.body.data, {
    incidents: [],
    pagination: {
      page: 1,
      limit: 10,
      totalItems: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  });
  assert.deepEqual(setup.getFilter(), {});
  assert.equal(setup.findCalls.length, 1);
  const state = setup.getState();
  assert.equal(state.lean, true);
  assert.equal(state.skip, 0);
  assert.equal(state.limit, 10);
  assert.deepEqual(state.sort, { createdAt: -1, _id: -1 });
  assert.ok(!state.select.includes('description'));
  assert.ok(!state.select.includes('resolutionNotes'));
  assert.ok(!state.select.includes('activity'));
  assert.deepEqual(state.populate, [
    { path: 'reportedBy', select: 'name' },
    { path: 'assignedTo', select: 'name' },
  ]);
});

test('GET /api/v1/incidents paginates deterministically and returns safe compact projections', async () => {
  const reporter = createFakeUser({ name: 'Sai Krishna' });
  const assignee = createFakeUser({ name: 'Priya Sharma' });
  const items = [
    {
      _id: new mongoose.Types.ObjectId(),
      incidentNumber: 'INC-0025',
      title: 'Latest incident',
      description: 'Description must not be included in the list.',
      priority: 'P2',
      status: 'investigating',
      category: 'application',
      affectedService: 'Checkout API',
      reportedBy: { _id: reporter._id, name: reporter.name, email: reporter.email },
      assignedTo: { _id: assignee._id, name: assignee.name, email: assignee.email },
      resolutionNotes: 'Not included.',
      createdAt: new Date('2026-01-08T00:00:00.000Z'),
      updatedAt: new Date('2026-01-09T00:00:00.000Z'),
    },
  ];
  const setup = setupListTest({ totalItems: 25, items });
  const response = await request(setup.app)
    .get(`${BASE_URL}?page=2&limit=10`)
    .set('Authorization', setup.token);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data.pagination, {
    page: 2,
    limit: 10,
    totalItems: 25,
    totalPages: 3,
    hasNextPage: true,
    hasPreviousPage: true,
  });
  const state = setup.getState();
  assert.equal(state.skip, 10);
  assert.equal(state.limit, 10);
  assert.deepEqual(state.sort, { createdAt: -1, _id: -1 });

  const [incident] = response.body.data.incidents;
  assert.deepEqual(Object.keys(incident).sort(), [
    'affectedService',
    'assignedTo',
    'category',
    'createdAt',
    'id',
    'incidentNumber',
    'priority',
    'reportedBy',
    'status',
    'title',
    'updatedAt',
  ]);
  assert.deepEqual(incident.reportedBy, { id: reporter.id, name: 'Sai Krishna' });
  assert.deepEqual(incident.assignedTo, { id: assignee.id, name: 'Priya Sharma' });
  assert.equal(incident.createdAt, '2026-01-08T00:00:00.000Z');
  assert.ok(!('description' in incident));
  assert.ok(!('resolutionNotes' in incident));

  const text = JSON.stringify(response.body);
  assert.ok(!text.includes('passwordHash'));
  assert.ok(!text.includes('@example.com'));
});

test('GET /api/v1/incidents rejects invalid pagination and unknown filters with 400', async () => {
  const setup = setupListTest({ totalItems: 0, items: [] });
  const invalidQueries = [
    'page=0',
    'page=-1',
    'page=1.5',
    'page=abc',
    'limit=0',
    'limit=101',
    'limit=abc',
    'status=reported',
  ];

  for (const query of invalidQueries) {
    const response = await request(setup.app)
      .get(`${BASE_URL}?${query}`)
      .set('Authorization', setup.token);

    assert.equal(response.status, 400, `Expected ${query} to be rejected`);
    assert.equal(response.body.message, 'Validation failed');
  }

  assert.equal(setup.findCalls.length, 0);
  assert.equal(setup.countStub.length, 0);
});

test('GET /api/v1/incidents rejects an unauthenticated request with 401', async () => {
  const actor = createFakeUser();
  const lookup = stubUserLookup([actor]);
  const findCalls = stubMethod(Incident, 'find', async () => {
    throw new Error('Incident.find must not be called without authentication');
  });

  const response = await request(createTestApp()).get(BASE_URL);

  assert.equal(response.status, 401);
  assert.equal(response.body.message, 'Authentication required');
  assert.equal(lookup.calls.length, 0);
  assert.equal(findCalls.length, 0);
});
