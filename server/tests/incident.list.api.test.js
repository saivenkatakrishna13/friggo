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
  createFakeUser,
  createQuery,
  createTestApp,
  mongoose,
  request,
  restoreAll,
  stubMethod,
  stubUserLookup,
} = await import('./incidentTestUtils.js');
const { listIncidentsQuerySchema } = await import('../src/validators/incident.validators.js');

const BASE_URL = '/api/v1/incidents';

afterEach(() => {
  restoreAll();
});

function expectIssue(result, field) {
  assert.equal(result.success, false);
  if (field) {
    assert.ok(
      result.error.issues.some((issue) => issue.path.join('.') === field),
      `Expected an issue on "${field}", got: ${result.error.issues.map((issue) => issue.path.join('.')).join(', ')}`
    );
  }
}

function setupListTest({
  actor = createFakeUser({ name: 'Sai Krishna' }),
  totalItems = 0,
  items = [],
} = {}) {
  const lookup = stubUserLookup([actor]);
  const countCalls = stubMethod(Incident, 'countDocuments', async () => totalItems);
  let capturedFilter = null;
  let capturedState = null;
  const findCalls = stubMethod(Incident, 'find', (filter) => {
    capturedFilter = filter;
    return createQuery((state) => {
      capturedState = state;
      return items.slice(state.skip, state.skip + state.limit);
    });
  });

  return {
    app: createTestApp(),
    token: authHeaderFor(actor),
    actor,
    lookup,
    countCalls,
    findCalls,
    getFilter: () => capturedFilter,
    getState: () => capturedState,
  };
}

test('listIncidentsQuerySchema accepts and trims all supported filters', () => {
  const result = listIncidentsQuerySchema.safeParse({
    page: '2',
    limit: '25',
    search: '  Gateway  ',
    status: 'investigating',
    priority: 'P1',
    category: 'application',
    assignedTo: 'me',
    reportedBy: '507f1f77bcf86cd799439011',
    from: '2024-02-29',
    to: '2024-02-29',
    sortBy: 'priority',
    order: 'asc',
  });

  assert.equal(result.success, true);
  assert.deepEqual(result.data, {
    page: 2,
    limit: 25,
    search: 'Gateway',
    status: 'investigating',
    priority: 'P1',
    category: 'application',
    assignedTo: 'me',
    reportedBy: '507f1f77bcf86cd799439011',
    from: '2024-02-29',
    to: '2024-02-29',
    sortBy: 'priority',
    order: 'asc',
  });
});

test('listIncidentsQuerySchema rejects invalid filters, dates, sorting and unknown keys', () => {
  const invalidCases = [
    [{ search: '   ' }, 'search'],
    [{ search: 'A'.repeat(101) }, 'search'],
    [{ search: ['a', 'b'] }, 'search'],
    [{ search: { $regex: 'gateway' } }, 'search'],
    [{ status: 'open' }, 'status'],
    [{ status: ['reported', 'resolved'] }, 'status'],
    [{ status: { $ne: 'resolved' } }, 'status'],
    [{ priority: 'P5' }, 'priority'],
    [{ category: 'frontend' }, 'category'],
    [{ assignedTo: 'not-an-id' }, 'assignedTo'],
    [{ assignedTo: 'ME' }, 'assignedTo'],
    [{ reportedBy: 'unassigned' }, 'reportedBy'],
    [{ reportedBy: 'not-an-id' }, 'reportedBy'],
    [{ from: '2026-02-30' }, 'from'],
    [{ from: '2026-02-29' }, 'from'],
    [{ to: '2026-1-1' }, 'to'],
    [{ to: '2026-13-01' }, 'to'],
    [{ to: '2026-01-01T00:00:00.000Z' }, 'to'],
    [{ from: '2026-02-02', to: '2026-02-01' }, 'to'],
    [{ sortBy: 'title' }, 'sortBy'],
    [{ order: 'up' }, 'order'],
    [{ page: '0' }, 'page'],
    [{ limit: '101' }, 'limit'],
    [{ unknownFilter: 'value' }, undefined],
  ];

  for (const [input, field] of invalidCases) {
    expectIssue(listIncidentsQuerySchema.safeParse(input), field);
  }
});

test('GET /api/v1/incidents combines all filters with AND and counts before pagination', async () => {
  const items = Array.from({ length: 7 }, (_, index) => ({
    _id: new mongoose.Types.ObjectId(),
    incidentNumber: 'INC-' + String(index + 1).padStart(4, '0'),
    status: 'investigating',
  }));
  const setup = setupListTest({ totalItems: items.length, items });
  const assignedId = new mongoose.Types.ObjectId().toString();
  const query = new URLSearchParams({
    search: '  gateway  ',
    status: 'investigating',
    priority: 'P2',
    category: 'application',
    assignedTo: assignedId,
    reportedBy: 'me',
    from: '2026-01-10',
    to: '2026-01-12',
    sortBy: 'updatedAt',
    order: 'asc',
    page: '2',
    limit: '5',
  });

  const response = await request(setup.app)
    .get(`${BASE_URL}?${query}`)
    .set('Authorization', setup.token);

  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Incidents retrieved successfully');
  assert.deepEqual(
    response.body.data.incidents.map((row) => row.incidentNumber),
    ['INC-0006', 'INC-0007']
  );
  assert.deepEqual(response.body.data.pagination, {
    page: 2,
    limit: 5,
    totalItems: 7,
    totalPages: 2,
    hasNextPage: false,
    hasPreviousPage: true,
  });

  const filter = setup.getFilter();
  assert.equal(filter.status, 'investigating');
  assert.equal(filter.priority, 'P2');
  assert.equal(filter.category, 'application');
  assert.ok(filter.assignedTo instanceof mongoose.Types.ObjectId);
  assert.equal(filter.assignedTo.toString(), assignedId);
  assert.ok(filter.reportedBy instanceof mongoose.Types.ObjectId);
  assert.equal(filter.reportedBy.toString(), setup.actor.id);
  assert.deepEqual(filter.createdAt, {
    $gte: new Date('2026-01-10T00:00:00.000Z'),
    $lt: new Date('2026-01-13T00:00:00.000Z'),
  });
  assert.deepEqual(filter.$or, [
    { incidentNumber: { $regex: 'gateway', $options: 'i' } },
    { title: { $regex: 'gateway', $options: 'i' } },
    { description: { $regex: 'gateway', $options: 'i' } },
    { affectedService: { $regex: 'gateway', $options: 'i' } },
  ]);
  assert.deepEqual(setup.countCalls[0][0], filter);
  assert.deepEqual(setup.findCalls[0][0], filter);

  const state = setup.getState();
  assert.equal(state.lean, true);
  assert.deepEqual(state.sort, { updatedAt: 1, _id: 1 });
  assert.equal(state.skip, 5);
  assert.equal(state.limit, 5);
  assert.ok(!state.select.includes('description'));
  assert.ok(!state.select.includes('resolutionNotes'));
  assert.deepEqual(state.populate, [
    { path: 'reportedBy', select: 'name' },
    { path: 'assignedTo', select: 'name' },
  ]);
});

test('GET /api/v1/incidents treats search as a literal escaped case-insensitive substring', async () => {
  const setup = setupListTest();
  const query = new URLSearchParams({ search: '  payment.*(gateway)+[v2]?  ' });

  const response = await request(setup.app)
    .get(`${BASE_URL}?${query}`)
    .set('Authorization', setup.token);

  assert.equal(response.status, 200);
  const filter = setup.getFilter();
  const escaped = 'payment\\.\\*\\(gateway\\)\\+\\[v2\\]\\?';
  assert.deepEqual(filter, {
    $or: [
      { incidentNumber: { $regex: escaped, $options: 'i' } },
      { title: { $regex: escaped, $options: 'i' } },
      { description: { $regex: escaped, $options: 'i' } },
      { affectedService: { $regex: escaped, $options: 'i' } },
    ],
  });
  assert.ok(!('$where' in filter));
});

test('GET /api/v1/incidents resolves me filters from req.user and supports unassigned and object IDs', async () => {
  const setup = setupListTest();

  const meResponse = await request(setup.app)
    .get(`${BASE_URL}?assignedTo=me&reportedBy=me`)
    .set('Authorization', setup.token);
  assert.equal(meResponse.status, 200);
  const meFilter = setup.getFilter();
  assert.ok(meFilter.assignedTo instanceof mongoose.Types.ObjectId);
  assert.ok(meFilter.reportedBy instanceof mongoose.Types.ObjectId);
  assert.equal(meFilter.assignedTo.toString(), setup.actor.id);
  assert.equal(meFilter.reportedBy.toString(), setup.actor.id);

  const unassignedResponse = await request(setup.app)
    .get(`${BASE_URL}?assignedTo=unassigned&status=reported`)
    .set('Authorization', setup.token);
  assert.equal(unassignedResponse.status, 200);
  assert.deepEqual(setup.getFilter(), { status: 'reported', assignedTo: null });

  const reporterId = new mongoose.Types.ObjectId().toString();
  const objectIdResponse = await request(setup.app)
    .get(`${BASE_URL}?reportedBy=${reporterId}`)
    .set('Authorization', setup.token);
  assert.equal(objectIdResponse.status, 200);
  const objectIdFilter = setup.getFilter();
  assert.ok(objectIdFilter.reportedBy instanceof mongoose.Types.ObjectId);
  assert.equal(objectIdFilter.reportedBy.toString(), reporterId);
});

test('GET /api/v1/incidents treats from and to as UTC calendar dates with an exclusive next-day end boundary', async () => {
  const setup = setupListTest();
  const cases = [
    {
      params: { from: '2026-03-15', to: '2026-03-15' },
      createdAt: {
        $gte: new Date('2026-03-15T00:00:00.000Z'),
        $lt: new Date('2026-03-16T00:00:00.000Z'),
      },
    },
    {
      params: { from: '2026-03-15' },
      createdAt: { $gte: new Date('2026-03-15T00:00:00.000Z') },
    },
    {
      params: { to: '2026-03-15' },
      createdAt: { $lt: new Date('2026-03-16T00:00:00.000Z') },
    },
    {
      params: { to: '2026-12-31' },
      createdAt: { $lt: new Date('2027-01-01T00:00:00.000Z') },
    },
    {
      params: { from: '2024-02-28', to: '2024-02-29' },
      createdAt: {
        $gte: new Date('2024-02-28T00:00:00.000Z'),
        $lt: new Date('2024-03-01T00:00:00.000Z'),
      },
    },
  ];

  for (const testCase of cases) {
    const query = new URLSearchParams(testCase.params);
    const response = await request(setup.app)
      .get(`${BASE_URL}?${query}`)
      .set('Authorization', setup.token);

    assert.equal(response.status, 200, `Expected 200 for ${query}`);
    assert.deepEqual(setup.getFilter(), { createdAt: testCase.createdAt });
  }
});

test('GET /api/v1/incidents rejects malformed filters, operators, arrays and unsafe pagination with 400', async () => {
  const setup = setupListTest();
  const invalidQueries = [
    'unknownFilter=1',
    'team=platform',
    'search=',
    'search=%20%20',
    `search=${'A'.repeat(101)}`,
    'search%5B%24regex%5D=gateway',
    'status=open',
    'status=reported&status=resolved',
    'status%5B%24ne%5D=resolved',
    'priority=P5',
    'priority=P1&priority=P2',
    'category=frontend',
    'assignedTo=invalid',
    'assignedTo=ME',
    'assignedTo=me&assignedTo=unassigned',
    'reportedBy=invalid',
    'reportedBy=unassigned',
    'from=2026-02-30',
    'from=2026-02-29',
    'from=2026-1-1',
    'from=2026-01-01T00%3A00%3A00.000Z',
    'from=2026-02-02&to=2026-02-01',
    'to=2026-13-01',
    'sortBy=title',
    'sortBy=createdAt&sortBy=priority',
    'order=up',
    'page=0',
    'limit=101',
    'limit=0',
    'page=abc',
    'cursor=start&page=2',
    'cursor=priority.asc.P1.507f1f77bcf86cd799439011',
    'cursor=createdAt.desc.P1.507f1f77bcf86cd799439011',
    'cursor[$gt]=1',
    'page=9007199254740992',
    '%24or=status',
  ];

  for (const field of ['limit', 'page']) {
    const response = await request(setup.app)
      .get(`${BASE_URL}?${field}=1&${field}=10`)
      .set('Authorization', setup.token)
      .expect(400);
    assert.deepEqual(response.body.errors, [
      { field, message: 'Provide a single positive integer' },
    ]);
  }

  for (const query of invalidQueries) {
    const response = await request(setup.app)
      .get(`${BASE_URL}?${query}`)
      .set('Authorization', setup.token);

    assert.equal(response.status, 400, `Expected 400 for ${query}`);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, 'Validation failed');
  }

  assert.equal(setup.countCalls.length, 0);
  assert.equal(setup.findCalls.length, 0);
});

test('GET /api/v1/incidents returns matching totals and an empty list for a page past the end', async () => {
  const items = Array.from({ length: 23 }, (_, index) => ({
    _id: new mongoose.Types.ObjectId(),
    incidentNumber: 'INC-' + String(index + 1).padStart(4, '0'),
    status: 'resolved',
  }));
  const setup = setupListTest({ totalItems: items.length, items });

  const pageThree = await request(setup.app)
    .get(`${BASE_URL}?status=resolved&page=3&limit=10`)
    .set('Authorization', setup.token);
  assert.equal(pageThree.status, 200);
  assert.deepEqual(
    pageThree.body.data.incidents.map((row) => row.incidentNumber),
    ['INC-0021', 'INC-0022', 'INC-0023']
  );
  assert.deepEqual(pageThree.body.data.pagination, {
    page: 3,
    limit: 10,
    totalItems: 23,
    totalPages: 3,
    hasNextPage: false,
    hasPreviousPage: true,
  });
  assert.equal(setup.getState().skip, 20);
  assert.equal(setup.getState().limit, 10);
  assert.deepEqual(setup.countCalls[0][0], { status: 'resolved' });
  assert.deepEqual(setup.findCalls[0][0], { status: 'resolved' });

  const pastEnd = await request(setup.app)
    .get(`${BASE_URL}?status=resolved&page=4&limit=10`)
    .set('Authorization', setup.token);
  assert.equal(pastEnd.status, 200);
  assert.deepEqual(pastEnd.body.data.incidents, []);
  assert.deepEqual(pastEnd.body.data.pagination, {
    page: 4,
    limit: 10,
    totalItems: 23,
    totalPages: 3,
    hasNextPage: false,
    hasPreviousPage: true,
  });
  assert.equal(setup.getState().skip, 30);
  assert.equal(setup.getState().limit, 10);
  assert.equal(setup.countCalls.length, 2);
  for (const call of setup.countCalls) {
    assert.deepEqual(call[0], { status: 'resolved' });
  }
});

test('GET /api/v1/incidents sorts by the allowlist with a stable _id tie-breaker', async () => {
  const setup = setupListTest();
  const cases = [
    ['', { createdAt: -1, _id: -1 }],
    ['?sortBy=createdAt&order=asc', { createdAt: 1, _id: 1 }],
    ['?order=asc', { createdAt: 1, _id: 1 }],
    ['?sortBy=updatedAt&order=desc', { updatedAt: -1, _id: -1 }],
    ['?sortBy=updatedAt&order=asc', { updatedAt: 1, _id: 1 }],
    ['?sortBy=priority&order=asc', { priority: 1, _id: 1 }],
    ['?sortBy=priority&order=desc', { priority: -1, _id: -1 }],
  ];

  for (const [query, expectedSort] of cases) {
    const response = await request(setup.app)
      .get(`${BASE_URL}${query}`)
      .set('Authorization', setup.token);

    assert.equal(response.status, 200, `Expected 200 for ${query}`);
    assert.deepEqual(setup.getState().sort, expectedSort, `Wrong sort for ${query}`);
    assert.ok('_id' in setup.getState().sort);
  }
});

test('GET /api/v1/incidents returns only safe summary fields for filtered results', async () => {
  const actor = createFakeUser({ name: 'Sai Krishna' });
  const reporterId = new mongoose.Types.ObjectId();
  const assigneeId = new mongoose.Types.ObjectId();
  const items = [
    {
      _id: new mongoose.Types.ObjectId(),
      incidentNumber: 'INC-0099',
      title: 'Filtered gateway failure',
      description: 'secret description marker',
      priority: 'P1',
      status: 'investigating',
      category: 'application',
      affectedService: 'Payment Gateway',
      reportedBy: {
        _id: reporterId,
        name: 'Sai Krishna',
        email: 'sai@example.com',
        passwordHash: 'secret-hash',
        isActive: true,
      },
      assignedTo: {
        _id: assigneeId,
        name: 'Priya Sharma',
        email: 'priya@example.com',
        passwordHash: 'secret-hash',
      },
      resolutionNotes: 'secret resolution notes',
      resolvedAt: new Date('2026-01-06T00:00:00.000Z'),
      __v: 4,
      createdAt: new Date('2026-01-05T00:00:00.000Z'),
      updatedAt: new Date('2026-01-07T00:00:00.000Z'),
    },
  ];
  const setup = setupListTest({ actor, totalItems: 1, items });

  const response = await request(setup.app)
    .get(`${BASE_URL}?status=investigating&priority=P1`)
    .set('Authorization', setup.token);

  assert.equal(response.status, 200);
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
  assert.deepEqual(incident.reportedBy, { id: reporterId.toString(), name: 'Sai Krishna' });
  assert.deepEqual(incident.assignedTo, { id: assigneeId.toString(), name: 'Priya Sharma' });

  const text = JSON.stringify(response.body);
  assert.ok(!text.includes('passwordHash'));
  assert.ok(!text.includes('secret-hash'));
  assert.ok(!text.includes('@example.com'));
  assert.ok(!text.includes('secret description'));
  assert.ok(!text.includes('secret resolution'));
  assert.ok(!text.includes('__v'));
});

test('GET /api/v1/incidents still rejects unauthenticated requests when filters are supplied', async () => {
  const setup = setupListTest();

  const response = await request(setup.app).get(`${BASE_URL}?status=reported&priority=P1`);

  assert.equal(response.status, 401);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Authentication required',
    errors: [],
  });
  assert.equal(setup.countCalls.length, 0);
  assert.equal(setup.findCalls.length, 0);
});
