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
  IncidentActivity,
  User,
  authHeaderFor,
  createFakeUser,
  createQuery,
  createTestApp,
  mongoose,
  request,
  restoreAll,
  stubActivityCreate,
  stubMethod,
  stubUserLookup,
} = await import('./incidentTestUtils.js');

const BASE_URL = '/api/v1/incidents';
const ENGINEERS_URL = '/api/v1/users/engineers';

afterEach(() => {
  restoreAll();
});

function setupCommentTest({ exists = true } = {}) {
  const actor = createFakeUser({ name: 'Sai Krishna' });
  const other = createFakeUser({ name: 'Priya Sharma', email: 'priya@example.com' });
  stubUserLookup([actor, other]);
  const existsCalls = stubMethod(Incident, 'exists', async () => (exists ? { _id: 'x' } : null));
  const activities = stubActivityCreate();
  return {
    app: createTestApp(),
    actor,
    other,
    existsCalls,
    activities,
    token: authHeaderFor(actor),
  };
}

function createLeanActivity(overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId(),
    action: 'status_changed',
    message: 'Status changed from Reported to Investigating.',
    actor: { _id: new mongoose.Types.ObjectId(), name: 'Sai Krishna' },
    changes: [{ field: 'status', previousValue: 'reported', newValue: 'investigating' }],
    createdAt: new Date('2026-01-05T00:00:00.000Z'),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

test('POST /api/v1/incidents/:id/comments stores a plain-text comment activity and returns 201', async () => {
  const setup = setupCommentTest();
  const incidentId = new mongoose.Types.ObjectId().toString();
  const message = '  The database connection pool is being investigated.  ';

  const response = await request(setup.app)
    .post(`${BASE_URL}/${incidentId}/comments`)
    .set('Authorization', setup.token)
    .send({ message });

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, 'Comment added successfully');
  const activity = response.body.data.activity;
  assert.deepEqual(Object.keys(activity).sort(), [
    'action',
    'actor',
    'changes',
    'createdAt',
    'id',
    'message',
  ]);
  assert.equal(activity.action, 'comment_added');
  assert.equal(activity.message, 'The database connection pool is being investigated.');
  assert.deepEqual(activity.actor, { id: setup.actor.id, name: 'Sai Krishna' });
  assert.deepEqual(activity.changes, []);
  assert.match(activity.createdAt, /^\d{4}-\d{2}-\d{2}T/);

  assert.equal(setup.existsCalls.length, 1);
  assert.deepEqual(setup.existsCalls[0][0], { _id: incidentId });
  assert.equal(setup.activities.length, 1);
  assert.equal(setup.activities[0].payload.action, 'comment_added');
  assert.equal(setup.activities[0].payload.actor, setup.actor.id);
  assert.equal(
    setup.activities[0].payload.message,
    'The database connection pool is being investigated.'
  );
  assert.equal(setup.activities[0].payload.incident, incidentId);
});

test('POST /api/v1/incidents/:id/comments allows comments on resolved incidents and stores plain text', async () => {
  const setup = setupCommentTest();
  const incidentId = new mongoose.Types.ObjectId().toString();
  const message = '<script>alert(1)</script> The pool is being investigated.';

  const response = await request(setup.app)
    .post(`${BASE_URL}/${incidentId}/comments`)
    .set('Authorization', setup.token)
    .send({ message });

  assert.equal(response.status, 201);
  assert.equal(response.body.data.activity.message, message);
  assert.equal(setup.activities[0].payload.message, message);
});

test('POST /api/v1/incidents/:id/comments rejects empty, whitespace-only and excessive comments with 400', async () => {
  const setup = setupCommentTest();
  const incidentId = new mongoose.Types.ObjectId().toString();

  for (const body of [{}, { message: '' }, { message: '   \n ' }, { message: 'A'.repeat(1001) }]) {
    const response = await request(setup.app)
      .post(`${BASE_URL}/${incidentId}/comments`)
      .set('Authorization', setup.token)
      .send(body);

    assert.equal(response.status, 400);
    assert.ok(response.body.errors.some((error) => error.field === 'message'));
  }

  assert.equal(setup.existsCalls.length, 0);
  assert.equal(setup.activities.length, 0);
});

test('POST /api/v1/incidents/:id/comments rejects client actor spoofing and unknown fields', async () => {
  const setup = setupCommentTest();
  const incidentId = new mongoose.Types.ObjectId().toString();

  const response = await request(setup.app)
    .post(`${BASE_URL}/${incidentId}/comments`)
    .set('Authorization', setup.token)
    .send({ message: 'Valid comment.', actor: setup.other.id, createdAt: '2026-01-01T00:00:00Z' });

  assert.equal(response.status, 400);
  const fields = response.body.errors.map((error) => error.field);
  assert.ok(fields.includes('actor'));
  assert.ok(fields.includes('createdAt'));
  assert.equal(setup.existsCalls.length, 0);
});

test('POST /api/v1/incidents/:id/comments returns 404 for a missing incident', async () => {
  const setup = setupCommentTest({ exists: false });
  const incidentId = new mongoose.Types.ObjectId().toString();

  const response = await request(setup.app)
    .post(`${BASE_URL}/${incidentId}/comments`)
    .set('Authorization', setup.token)
    .send({ message: 'The pool is being investigated.' });

  assert.equal(response.status, 404);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Incident not found',
    errors: [],
  });
  assert.equal(setup.activities.length, 0);
});

test('POST /api/v1/incidents/:id/comments rejects unauthenticated requests and malformed ids', async () => {
  const setup = setupCommentTest();
  const incidentId = new mongoose.Types.ObjectId().toString();

  const unauthenticated = await request(setup.app)
    .post(`${BASE_URL}/${incidentId}/comments`)
    .send({ message: 'The pool is being investigated.' });
  assert.equal(unauthenticated.status, 401);

  const malformed = await request(setup.app)
    .post(`${BASE_URL}/bad-id/comments`)
    .set('Authorization', setup.token)
    .send({ message: 'The pool is being investigated.' });
  assert.equal(malformed.status, 400);
  assert.ok(malformed.body.errors.some((error) => error.field === 'id'));

  assert.equal(setup.existsCalls.length, 0);
});

// ---------------------------------------------------------------------------
// Activity timeline
// ---------------------------------------------------------------------------

function setupTimelineTest({ exists = true, totalItems = 0, items = [] } = {}) {
  const actor = createFakeUser({ name: 'Sai Krishna' });
  stubUserLookup([actor]);
  const existsCalls = stubMethod(Incident, 'exists', async () => (exists ? { _id: 'x' } : null));
  const countCalls = stubMethod(IncidentActivity, 'countDocuments', async () => totalItems);
  let capturedFilter = null;
  let capturedState = null;
  const findCalls = stubMethod(IncidentActivity, 'find', (filter) => {
    capturedFilter = filter;
    return createQuery((state) => {
      capturedState = state;
      return items;
    });
  });

  return {
    app: createTestApp(),
    actor,
    token: authHeaderFor(actor),
    existsCalls,
    countCalls,
    findCalls,
    getFilter: () => capturedFilter,
    getState: () => capturedState,
  };
}

test('GET /api/v1/incidents/:id/activities returns a paginated timeline with safe actor projections', async () => {
  const actor = createFakeUser({ name: 'Sai Krishna' });
  const activities = [
    createLeanActivity({
      actor: { _id: actor._id, name: 'Sai Krishna', email: actor.email, passwordHash: 'secret' },
    }),
    createLeanActivity({
      action: 'comment_added',
      message: 'The database connection pool is being investigated.',
      changes: [],
      createdAt: new Date('2026-01-04T00:00:00.000Z'),
    }),
  ];
  const setup = setupTimelineTest({ totalItems: 2, items: activities });
  const incidentId = new mongoose.Types.ObjectId().toString();

  const response = await request(setup.app)
    .get(`${BASE_URL}/${incidentId}/activities?page=1&limit=20`)
    .set('Authorization', setup.token);

  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Incident activity retrieved successfully');
  assert.deepEqual(response.body.data.pagination, {
    page: 1,
    limit: 20,
    totalItems: 2,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const [first, second] = response.body.data.activities;
  assert.deepEqual(Object.keys(first).sort(), [
    'action',
    'actor',
    'changes',
    'createdAt',
    'id',
    'message',
  ]);
  assert.equal(first.action, 'status_changed');
  assert.equal(first.message, 'Status changed from Reported to Investigating.');
  assert.deepEqual(first.actor, { id: actor.id, name: 'Sai Krishna' });
  assert.deepEqual(first.changes, [
    { field: 'status', previousValue: 'reported', newValue: 'investigating' },
  ]);
  assert.equal(first.createdAt, '2026-01-05T00:00:00.000Z');
  assert.equal(second.action, 'comment_added');
  assert.deepEqual(second.changes, []);

  const text = JSON.stringify(response.body);
  assert.ok(!text.includes('passwordHash'));
  assert.ok(!text.includes('secret'));
  assert.ok(!text.includes('@example.com'));

  assert.deepEqual(setup.getFilter(), { incident: incidentId });
  assert.deepEqual(setup.countCalls[0][0], { incident: incidentId });
  const state = setup.getState();
  assert.equal(state.lean, true);
  assert.equal(state.skip, 0);
  assert.equal(state.limit, 20);
  assert.deepEqual(state.sort, { createdAt: -1, _id: -1 });
  assert.deepEqual(state.populate, { path: 'actor', select: 'name' });
  assert.ok(!state.select.includes('passwordHash'));
});

test('GET /api/v1/incidents/:id/activities uses default pagination and supports custom pages', async () => {
  const setup = setupTimelineTest({ totalItems: 12, items: [] });
  const incidentId = new mongoose.Types.ObjectId().toString();

  const defaultResponse = await request(setup.app)
    .get(`${BASE_URL}/${incidentId}/activities`)
    .set('Authorization', setup.token);
  assert.equal(defaultResponse.status, 200);
  assert.deepEqual(defaultResponse.body.data.pagination, {
    page: 1,
    limit: 20,
    totalItems: 12,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  assert.equal(setup.getState().skip, 0);
  assert.equal(setup.getState().limit, 20);

  const pageResponse = await request(setup.app)
    .get(`${BASE_URL}/${incidentId}/activities?page=2&limit=5`)
    .set('Authorization', setup.token);
  assert.equal(pageResponse.status, 200);
  assert.deepEqual(pageResponse.body.data.pagination, {
    page: 2,
    limit: 5,
    totalItems: 12,
    totalPages: 3,
    hasNextPage: true,
    hasPreviousPage: true,
  });
  assert.equal(setup.getState().skip, 5);
  assert.equal(setup.getState().limit, 5);
});

test('GET /api/v1/incidents/:id/activities returns an empty timeline when no activity exists', async () => {
  const setup = setupTimelineTest({ totalItems: 0, items: [] });
  const incidentId = new mongoose.Types.ObjectId().toString();

  const response = await request(setup.app)
    .get(`${BASE_URL}/${incidentId}/activities`)
    .set('Authorization', setup.token);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.data.activities, []);
  assert.equal(response.body.data.pagination.totalItems, 0);
  assert.equal(response.body.data.pagination.totalPages, 0);
});

test('GET /api/v1/incidents/:id/activities handles missing historical actor references', async () => {
  const setup = setupTimelineTest({
    totalItems: 1,
    items: [createLeanActivity({ actor: null })],
  });
  const incidentId = new mongoose.Types.ObjectId().toString();

  const response = await request(setup.app)
    .get(`${BASE_URL}/${incidentId}/activities`)
    .set('Authorization', setup.token);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.activities[0].actor, null);
});

test('GET /api/v1/incidents/:id/activities returns 404 for a missing incident', async () => {
  const setup = setupTimelineTest({ exists: false });
  const incidentId = new mongoose.Types.ObjectId().toString();

  const response = await request(setup.app)
    .get(`${BASE_URL}/${incidentId}/activities`)
    .set('Authorization', setup.token);

  assert.equal(response.status, 404);
  assert.equal(response.body.message, 'Incident not found');
  assert.equal(setup.countCalls.length, 0);
  assert.equal(setup.findCalls.length, 0);
});

test('GET /api/v1/incidents/:id/activities rejects invalid ids, pagination and unauthenticated access', async () => {
  const setup = setupTimelineTest({ totalItems: 0, items: [] });
  const incidentId = new mongoose.Types.ObjectId().toString();

  const malformed = await request(setup.app)
    .get(`${BASE_URL}/bad-id/activities`)
    .set('Authorization', setup.token);
  assert.equal(malformed.status, 400);
  assert.ok(malformed.body.errors.some((error) => error.field === 'id'));

  for (const query of ['page=0', 'limit=101', 'limit=0', 'page=abc', 'status=resolved']) {
    const response = await request(setup.app)
      .get(`${BASE_URL}/${incidentId}/activities?${query}`)
      .set('Authorization', setup.token);
    assert.equal(response.status, 400, `Expected ${query} to be rejected`);
  }

  const unauthenticated = await request(setup.app).get(`${BASE_URL}/${incidentId}/activities`);
  assert.equal(unauthenticated.status, 401);

  assert.equal(setup.existsCalls.length, 0);
});

test('activity routes are append-only through the public API', async () => {
  const actor = createFakeUser();
  stubUserLookup([actor]);
  const activityId = new mongoose.Types.ObjectId().toString();
  const incidentId = new mongoose.Types.ObjectId().toString();

  for (const path of [
    `${BASE_URL}/${incidentId}/activities/${activityId}`,
    `${BASE_URL}/${incidentId}/comments/${activityId}`,
  ]) {
    for (const method of ['put', 'patch', 'delete']) {
      const response = await request(createTestApp())
        [method](path)
        .set('Authorization', authHeaderFor(actor))
        .send({ message: 'Edited history.' });

      assert.equal(
        response.status,
        404,
        `Expected ${method.toUpperCase()} ${path} to be unavailable`
      );
    }
  }
});

// ---------------------------------------------------------------------------
// Engineers
// ---------------------------------------------------------------------------

function setupEngineersTest({ engineers = [] } = {}) {
  const actor = createFakeUser({ name: 'Sai Krishna' });
  stubUserLookup([actor]);
  let capturedFilter = null;
  let capturedState = null;
  const findCalls = stubMethod(User, 'find', (filter) => {
    capturedFilter = filter;
    return createQuery((state) => {
      capturedState = state;
      return engineers;
    });
  });

  return {
    app: createTestApp(),
    actor,
    token: authHeaderFor(actor),
    findCalls,
    getFilter: () => capturedFilter,
    getState: () => capturedState,
  };
}

test('GET /api/v1/users/engineers returns active engineers with only id, name and role', async () => {
  const engineer = createFakeUser({ name: 'Priya Sharma', email: 'priya@example.com' });
  const setup = setupEngineersTest({
    engineers: [
      {
        _id: engineer._id,
        name: engineer.name,
        role: engineer.role,
        email: engineer.email,
        isActive: true,
        passwordHash: '$2b$12$secret',
      },
    ],
  });

  const response = await request(setup.app).get(ENGINEERS_URL).set('Authorization', setup.token);

  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Engineers retrieved successfully');
  assert.deepEqual(response.body.data, {
    engineers: [{ id: engineer.id, name: 'Priya Sharma', role: 'engineer' }],
  });
  assert.deepEqual(Object.keys(response.body.data.engineers[0]).sort(), ['id', 'name', 'role']);

  const text = JSON.stringify(response.body);
  assert.ok(!text.includes('passwordHash'));
  assert.ok(!text.includes('secret'));
  assert.ok(!text.includes('@example.com'));
  assert.ok(!text.includes('isActive'));

  assert.equal(setup.findCalls.length, 1);
  assert.deepEqual(setup.getFilter(), { role: 'engineer', isActive: true });
  const state = setup.getState();
  assert.equal(state.lean, true);
  assert.deepEqual(state.sort, { name: 1, _id: 1 });
  assert.equal(state.limit, 100);
  assert.equal(state.select, 'name role');
});

test('GET /api/v1/users/engineers escapes name search input safely', async () => {
  const setup = setupEngineersTest({ engineers: [] });

  const response = await request(setup.app)
    .get(`${ENGINEERS_URL}?search=${encodeURIComponent('  Priya.*(ops)+  ')}`)
    .set('Authorization', setup.token);

  assert.equal(response.status, 200);
  assert.deepEqual(setup.getFilter(), {
    role: 'engineer',
    isActive: true,
    name: { $regex: 'Priya\\.\\*\\(ops\\)\\+', $options: 'i' },
  });
  assert.equal(setup.getState().lean, true);
});

test('GET /api/v1/users/engineers rejects overlong search, unknown query keys and unauthenticated access', async () => {
  const setup = setupEngineersTest({ engineers: [] });

  const overlong = await request(setup.app)
    .get(`${ENGINEERS_URL}?search=${'A'.repeat(61)}`)
    .set('Authorization', setup.token);
  assert.equal(overlong.status, 400);
  assert.ok(overlong.body.errors.some((error) => error.field === 'search'));

  const unknown = await request(setup.app)
    .get(`${ENGINEERS_URL}?role=admin`)
    .set('Authorization', setup.token);
  assert.equal(unknown.status, 400);

  const unauthenticated = await request(setup.app).get(ENGINEERS_URL);
  assert.equal(unauthenticated.status, 401);
  assert.equal(unauthenticated.body.message, 'Authentication required');

  assert.equal(setup.findCalls.length, 0);
});
