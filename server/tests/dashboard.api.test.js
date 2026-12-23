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

const DASHBOARD_URL = '/api/v1/dashboard/stats';
const DAY_IN_MS = 24 * 60 * 60 * 1000;

afterEach(() => {
  restoreAll();
});

function getUtcDateKeys() {
  const now = new Date();
  const todayStartMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: 7 }, (_item, index) =>
    new Date(todayStartMs - (6 - index) * DAY_IN_MS).toISOString().slice(0, 10)
  );
}

function createRecentIncident(overrides = {}) {
  const reporterId = new mongoose.Types.ObjectId();
  const assigneeId = new mongoose.Types.ObjectId();
  return {
    _id: new mongoose.Types.ObjectId(),
    incidentNumber: 'INC-0012',
    title: 'Payment gateway failure',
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
    resolvedAt: null,
    resolvedBy: null,
    __v: 4,
    createdAt: new Date('2026-01-08T00:00:00.000Z'),
    updatedAt: new Date('2026-01-09T00:00:00.000Z'),
    ...overrides,
  };
}

function setupDashboard({
  actor = createFakeUser({ name: 'Sai Krishna' }),
  aggregateResult = [{}],
  recentIncidents = [],
} = {}) {
  stubUserLookup([actor]);
  const aggregateCalls = stubMethod(Incident, 'aggregate', async () => aggregateResult);
  let capturedFindFilter;
  let capturedState = null;
  const findCalls = stubMethod(Incident, 'find', (filter) => {
    capturedFindFilter = filter;
    return createQuery((state) => {
      capturedState = state;
      return recentIncidents;
    });
  });

  return {
    app: createTestApp(),
    token: authHeaderFor(actor),
    actor,
    aggregateCalls,
    findCalls,
    getPipeline: (index = 0) => aggregateCalls[index]?.[0],
    getFindFilter: () => capturedFindFilter,
    getState: () => capturedState,
  };
}

test('GET /api/v1/dashboard/stats allows both roles to see the same team data', async () => {
  const engineer = createFakeUser({ name: 'Sai Krishna', email: 'sai@example.com' });
  const admin = createFakeUser({ name: 'Admin User', role: 'admin', email: 'admin@example.com' });
  stubUserLookup([engineer, admin]);
  const aggregateResult = [
    {
      totals: [
        {
          total: 8,
          active: 3,
          resolved: 5,
          activeP1: 2,
          unassignedActive: 1,
          activeAssignedToMe: 1,
        },
      ],
      byStatus: [
        { _id: 'reported', count: 2 },
        { _id: 'investigating', count: 1 },
        { _id: 'resolved', count: 5 },
      ],
      byPriority: [
        { _id: 'P1', count: 3 },
        { _id: 'P3', count: 5 },
      ],
      byCategory: [
        { _id: 'application', count: 6 },
        { _id: 'database', count: 2 },
      ],
      createdTrend: [],
      resolvedTrend: [],
    },
  ];
  const aggregateCalls = stubMethod(Incident, 'aggregate', async () => aggregateResult);
  stubMethod(Incident, 'find', () => createQuery(() => []));
  const app = createTestApp();

  const engineerResponse = await request(app)
    .get(DASHBOARD_URL)
    .set('Authorization', authHeaderFor(engineer));
  const adminResponse = await request(app)
    .get(DASHBOARD_URL)
    .set('Authorization', authHeaderFor(admin));

  assert.equal(engineerResponse.status, 200);
  assert.equal(adminResponse.status, 200);
  assert.equal(engineerResponse.body.message, 'Dashboard statistics retrieved successfully');
  assert.deepEqual(adminResponse.body, engineerResponse.body);
  assert.equal(aggregateCalls.length, 2);

  const engineerIds = [];
  const adminIds = [];
  const collectObjectIds = (value, target) => {
    if (value instanceof mongoose.Types.ObjectId) {
      target.push(value.toString());
      return;
    }

    if (Array.isArray(value)) {
      value.forEach((item) => collectObjectIds(item, target));
      return;
    }

    if (value && typeof value === 'object') {
      Object.values(value).forEach((item) => collectObjectIds(item, target));
    }
  };
  collectObjectIds(aggregateCalls[0][0], engineerIds);
  collectObjectIds(aggregateCalls[1][0], adminIds);
  assert.ok(engineerIds.includes(engineer.id));
  assert.ok(adminIds.includes(admin.id));
});

test('GET /api/v1/dashboard/stats returns zero counts and a zero-filled seven-day trend for an empty dashboard', async () => {
  const setup = setupDashboard({ aggregateResult: [], recentIncidents: [] });
  const dateKeys = getUtcDateKeys();

  const response = await request(setup.app).get(DASHBOARD_URL).set('Authorization', setup.token);

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.deepEqual(response.body.data, {
    total: 0,
    active: 0,
    resolved: 0,
    activeP1: 0,
    unassignedActive: 0,
    activeAssignedToMe: 0,
    byStatus: {
      reported: 0,
      investigating: 0,
      monitoring: 0,
      resolved: 0,
    },
    byPriority: {
      P1: 0,
      P2: 0,
      P3: 0,
      P4: 0,
    },
    byCategory: {
      infrastructure: 0,
      application: 0,
      database: 0,
      network: 0,
      security: 0,
      other: 0,
    },
    trend: dateKeys.map((date) => ({ date, created: 0, resolved: 0 })),
    recentIncidents: [],
  });
});

test('GET /api/v1/dashboard/stats maps aggregates, fills missing enum days and returns safe recent incidents', async () => {
  const dateKeys = getUtcDateKeys();
  const recent = createRecentIncident();
  const aggregateResult = [
    {
      totals: [
        {
          total: 8,
          active: 3,
          resolved: 5,
          activeP1: 2,
          unassignedActive: 1,
          activeAssignedToMe: 1,
        },
      ],
      byStatus: [
        { _id: 'reported', count: 2 },
        { _id: 'investigating', count: 1 },
        { _id: 'resolved', count: 5 },
      ],
      byPriority: [
        { _id: 'P1', count: 3 },
        { _id: 'P3', count: 5 },
      ],
      byCategory: [
        { _id: 'application', count: 6 },
        { _id: 'database', count: 2 },
      ],
      createdTrend: [
        { _id: dateKeys[0], count: 1 },
        { _id: dateKeys[3], count: 2 },
        { _id: dateKeys[6], count: 1 },
      ],
      resolvedTrend: [
        { _id: dateKeys[2], count: 1 },
        { _id: dateKeys[6], count: 2 },
      ],
    },
  ];
  const setup = setupDashboard({ aggregateResult, recentIncidents: [recent] });

  const response = await request(setup.app).get(DASHBOARD_URL).set('Authorization', setup.token);

  assert.equal(response.status, 200);
  const stats = response.body.data;
  assert.equal(stats.total, 8);
  assert.equal(stats.active, 3);
  assert.equal(stats.resolved, 5);
  assert.equal(stats.activeP1, 2);
  assert.equal(stats.unassignedActive, 1);
  assert.equal(stats.activeAssignedToMe, 1);
  assert.deepEqual(stats.byStatus, {
    reported: 2,
    investigating: 1,
    monitoring: 0,
    resolved: 5,
  });
  assert.deepEqual(stats.byPriority, { P1: 3, P2: 0, P3: 5, P4: 0 });
  assert.deepEqual(stats.byCategory, {
    infrastructure: 0,
    application: 6,
    database: 2,
    network: 0,
    security: 0,
    other: 0,
  });

  const createdByDate = {
    [dateKeys[0]]: 1,
    [dateKeys[3]]: 2,
    [dateKeys[6]]: 1,
  };
  const resolvedByDate = {
    [dateKeys[2]]: 1,
    [dateKeys[6]]: 2,
  };
  assert.deepEqual(
    stats.trend,
    dateKeys.map((date) => ({
      date,
      created: createdByDate[date] ?? 0,
      resolved: resolvedByDate[date] ?? 0,
    }))
  );

  assert.equal(stats.recentIncidents.length, 1);
  const [incident] = stats.recentIncidents;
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
  assert.equal(incident.incidentNumber, 'INC-0012');
  assert.deepEqual(incident.reportedBy, {
    id: recent.reportedBy._id.toString(),
    name: 'Sai Krishna',
  });
  assert.deepEqual(incident.assignedTo, {
    id: recent.assignedTo._id.toString(),
    name: 'Priya Sharma',
  });

  const text = JSON.stringify(response.body);
  assert.ok(!text.includes('passwordHash'));
  assert.ok(!text.includes('secret-hash'));
  assert.ok(!text.includes('@example.com'));
  assert.ok(!text.includes('secret description'));
  assert.ok(!text.includes('secret resolution'));
  assert.ok(!text.includes('__v'));

  const state = setup.getState();
  assert.equal(state.lean, true);
  assert.deepEqual(state.sort, { createdAt: -1, _id: -1 });
  assert.equal(state.limit, 5);
  assert.ok(!state.select.includes('description'));
  assert.ok(!state.select.includes('resolutionNotes'));
  assert.ok(!state.select.includes('passwordHash'));
  assert.deepEqual(state.populate, [
    { path: 'reportedBy', select: 'name' },
    { path: 'assignedTo', select: 'name' },
  ]);
});

test('GET /api/v1/dashboard/stats pipeline uses bounded UTC trend buckets and ObjectId comparisons', async () => {
  const now = new Date();
  const todayStartMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const setup = setupDashboard({ aggregateResult: [{}], recentIncidents: [] });

  const response = await request(setup.app).get(DASHBOARD_URL).set('Authorization', setup.token);

  assert.equal(response.status, 200);

  const pipeline = setup.getPipeline();
  assert.equal(Array.isArray(pipeline), true);
  assert.equal(pipeline.length, 1);
  const { $facet: facets } = pipeline[0];

  assert.ok(facets.totals && facets.byStatus && facets.byPriority && facets.byCategory);
  assert.ok(facets.createdTrend && facets.resolvedTrend);

  assert.deepEqual(facets.byStatus, [{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  assert.deepEqual(facets.byPriority, [{ $group: { _id: '$priority', count: { $sum: 1 } } }]);
  assert.deepEqual(facets.byCategory, [{ $group: { _id: '$category', count: { $sum: 1 } } }]);

  const totalsGroup = facets.totals[0].$group;
  assert.ok(totalsGroup.total);
  assert.ok(totalsGroup.active);
  assert.ok(totalsGroup.resolved);
  assert.ok(totalsGroup.activeP1);
  assert.ok(totalsGroup.unassignedActive);
  assert.ok(totalsGroup.activeAssignedToMe);

  // Reopened incidents are active (not resolved) and are excluded from resolved metrics.
  const activeCondition = totalsGroup.active.$sum.$cond[0];
  assert.deepEqual(activeCondition, { $ne: ['$status', 'resolved'] });
  const resolvedCondition = totalsGroup.resolved.$sum.$cond[0];
  assert.deepEqual(resolvedCondition, { $eq: ['$status', 'resolved'] });

  const activeP1Condition = totalsGroup.activeP1.$sum.$cond[0];
  assert.deepEqual(activeP1Condition.$and[0], { $ne: ['$status', 'resolved'] });
  assert.deepEqual(activeP1Condition.$and[1], { $eq: ['$priority', 'P1'] });

  const unassignedCondition = totalsGroup.unassignedActive.$sum.$cond[0];
  assert.deepEqual(unassignedCondition.$and[0], { $ne: ['$status', 'resolved'] });
  assert.deepEqual(unassignedCondition.$and[1], {
    $eq: [{ $ifNull: ['$assignedTo', null] }, null],
  });

  const assignedToMeCondition = totalsGroup.activeAssignedToMe.$sum.$cond[0];
  assert.deepEqual(assignedToMeCondition.$and[0], { $ne: ['$status', 'resolved'] });
  assert.equal(assignedToMeCondition.$and[1].$eq[0], '$assignedTo');
  assert.ok(assignedToMeCondition.$and[1].$eq[1] instanceof mongoose.Types.ObjectId);
  assert.equal(assignedToMeCondition.$and[1].$eq[1].toString(), setup.actor.id);

  const createdMatch = facets.createdTrend[0].$match;
  assert.ok(createdMatch.createdAt.$gte instanceof Date);
  assert.ok(createdMatch.createdAt.$lt instanceof Date);
  assert.equal(
    createdMatch.createdAt.$gte.toISOString(),
    new Date(todayStartMs - 6 * DAY_IN_MS).toISOString()
  );
  assert.equal(
    createdMatch.createdAt.$lt.toISOString(),
    new Date(todayStartMs + DAY_IN_MS).toISOString()
  );
  assert.equal(
    createdMatch.createdAt.$lt.getTime() - createdMatch.createdAt.$gte.getTime(),
    7 * DAY_IN_MS
  );
  assert.equal(facets.createdTrend[1].$group._id.$dateToString.date, '$createdAt');
  assert.equal(facets.createdTrend[1].$group._id.$dateToString.timezone, 'UTC');

  const resolvedMatch = facets.resolvedTrend[0].$match;
  assert.equal(resolvedMatch.status, 'resolved');
  assert.deepEqual(resolvedMatch.resolvedAt, createdMatch.createdAt);
  assert.equal(facets.resolvedTrend[1].$group._id.$dateToString.date, '$resolvedAt');
  assert.equal(facets.resolvedTrend[1].$group._id.$dateToString.timezone, 'UTC');
});

test('GET /api/v1/dashboard/stats counts reopened incidents as active and excludes them from resolved metrics', async () => {
  const setup = setupDashboard({ aggregateResult: [{}], recentIncidents: [] });

  const response = await request(setup.app).get(DASHBOARD_URL).set('Authorization', setup.token);

  assert.equal(response.status, 200);
  const { $facet: facets } = setup.getPipeline()[0];
  const totalsGroup = facets.totals[0].$group;

  // A reopened incident has status investigating and no resolvedAt, so it is active.
  assert.deepEqual(totalsGroup.active.$sum.$cond[0], { $ne: ['$status', 'resolved'] });
  assert.deepEqual(totalsGroup.resolved.$sum.$cond[0], { $eq: ['$status', 'resolved'] });

  // Only currently resolved incidents enter the resolved trend by resolvedAt.
  const resolvedMatch = facets.resolvedTrend[0].$match;
  assert.equal(resolvedMatch.status, 'resolved');
  assert.ok(resolvedMatch.resolvedAt.$gte instanceof Date);
  assert.ok(resolvedMatch.resolvedAt.$lt instanceof Date);
  assert.ok(!('status' in facets.createdTrend[0].$match));
});

test('GET /api/v1/dashboard/stats rejects unauthenticated requests without running aggregates', async () => {
  const setup = setupDashboard();

  const response = await request(setup.app).get(DASHBOARD_URL);

  assert.equal(response.status, 401);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Authentication required',
    errors: [],
  });
  assert.equal(setup.aggregateCalls.length, 0);
  assert.equal(setup.findCalls.length, 0);
});

test('rejects unsupported dashboard filters before aggregation', async () => {
  const setup = setupDashboard();
  await request(setup.app)
    .get(DASHBOARD_URL + '?days=30')
    .set('Authorization', setup.token)
    .expect(400);
  assert.equal(setup.aggregateCalls.length, 0);
});
