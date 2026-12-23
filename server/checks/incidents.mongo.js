import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import mongoose from 'mongoose';
import request from 'supertest';

// Start an isolated single-node replica set. Never reuse the application's database.
async function replica(t) {
  const listener = createServer().listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const { port } = listener.address();
  await new Promise((resolve) => listener.close(resolve));
  const dir = await mkdtemp(join(tmpdir(), 'incidentflow-rs-'));
  const host = '127.0.0.1:' + port;
  const child = spawn(
    'mongod',
    [
      '--dbpath',
      dir,
      '--bind_ip',
      '127.0.0.1',
      '--port',
      String(port),
      '--replSet',
      'incidentTest',
      '--nounixsocket',
    ],
    { stdio: 'ignore' }
  );
  const closed = new Promise((resolve) => child.once('close', resolve));
  const uri = 'mongodb://' + host + '/incidentflow_test';
  const client = new mongoose.mongo.MongoClient(uri, {
    directConnection: true,
    serverSelectionTimeoutMS: 10000,
  });
  t.after(async () => {
    await mongoose.disconnect();
    await client.close();
    child.kill('SIGTERM');
    await closed;
    await rm(dir, { recursive: true, force: true });
  });
  await once(child, 'spawn');
  const admin = client.db('admin');
  await admin.command({ replSetInitiate: { _id: 'incidentTest', members: [{ _id: 0, host }] } });
  for (let i = 0; i < 100; i++) {
    if ((await admin.command({ hello: 1 })).isWritablePrimary)
      return uri + '?replicaSet=incidentTest';
    await delay(100);
  }
  throw new Error('Test replica set failed to elect a primary');
}

test('real incident transactions, concurrent writes and lifecycle', async (t) => {
  const uri = await replica(t);
  Object.assign(process.env, {
    NODE_ENV: 'test',
    PORT: '5001',
    MONGODB_URI: uri,
    JWT_SECRET: randomBytes(32).toString('hex'),
    JWT_EXPIRES_IN: '1h',
  });
  const { default: app } = await import('../src/app.js');
  await mongoose.connect(uri);
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const { Incident, IncidentActivity, Counter } = mongoose.models;
  const api = request(app);
  await api.get('/api/v1/health').expect(200);
  const { user, accessToken } = (
    await api
      .post('/api/v1/auth/register')
      .send({
        name: 'Test Engineer',
        email: 'engineer@example.com',
        password: randomBytes(16).toString('hex'),
      })
      .expect(201)
  ).body.data;
  const call = (method, path = '', body) =>
    api[method]('/api/v1/incidents' + path)
      .set('Authorization', 'Bearer ' + accessToken)
      .send(body);
  const stats = async () =>
    (
      await api
        .get('/api/v1/dashboard/stats')
        .set('Authorization', 'Bearer ' + accessToken)
        .expect(200)
    ).body.data;
  assert.equal((await stats()).total, 0);
  const payload = {
    title: 'Cache latency',
    description: 'Slow response for cache reads',
    affectedService: 'Cache',
    category: 'database',
    assignedTo: user.id,
  };
  const create = () => call('post', '', payload);
  // Force an activity failure after the incident and counter have been written.
  const failure = t.mock.method(IncidentActivity, 'create', async () => {
    throw new Error('Test activity failure');
  });
  await create().expect(500);
  failure.mock.restore();
  assert.equal(failure.mock.callCount(), 1);
  assert.equal(await Incident.countDocuments(), 0);
  assert.equal(await Counter.countDocuments(), 0);

  const results = await Promise.all(Array.from({ length: 6 }, create));
  assert.deepEqual(
    results.map((r) => r.status),
    Array(6).fill(201)
  );
  const rows = results.map((r) => r.body.data.incident);
  assert.equal(new Set(rows.map((row) => row.incidentNumber)).size, 6);
  assert.equal(await IncidentActivity.countDocuments(), 12);
  const { id, version } = rows[0];
  const path = '/' + id;
  const writes = await Promise.all(
    ['P1', 'P2'].map((priority) => call('patch', path + '/priority', { version, priority }))
  );
  assert.deepEqual(writes.map((r) => r.status).sort(), [200, 409]);
  assert.equal(
    await IncidentActivity.countDocuments({ incident: id, action: 'priority_changed' }),
    1
  );
  let current = writes.find((r) => r.status === 200).body.data.incident;
  for (const [method, action, body] of [
    ['patch', 'status', { status: 'investigating' }],
    ['patch', 'status', { status: 'monitoring' }],
    ['post', 'resolve', { resolutionNotes: 'Restarted cache' }],
    ['post', 'reopen', { reason: 'Latency returned' }],
  ]) {
    const response = await call(method, path + '/' + action, {
      ...body,
      version: current.version,
    }).expect(200);
    assert.equal(response.body.data.incident.version, current.version + 1);
    current = response.body.data.incident;
    if (action === 'resolve' || action === 'reopen') {
      const summary = await stats();
      const resolved = action === 'resolve' ? 1 : 0;
      assert.equal(summary.resolved, resolved);
      assert.equal(summary.activeAssignedToMe, 6 - resolved);
      assert.equal(summary.trend.length, 7);
      assert.equal(
        summary.trend.reduce((sum, day) => sum + day.resolved, 0),
        resolved
      );
      assert.equal(
        summary.trend.reduce((sum, day) => sum + day.created, 0),
        6
      );
      assert.equal(summary.recentIncidents.length, 5);
      assert.equal(summary.recentIncidents[0].reportedBy.id, user.id);
      assert.equal(summary.recentIncidents[0].assignedTo.name, user.name);
    }
  }
  assert.equal(current.status, 'investigating');
  assert.equal(current.resolvedAt, null);
  await call('post', path + '/comments', { message: 'Checking logs' }).expect(201);
  const history = (await call('get', path + '/activities').expect(200)).body.data.activities;
  assert.equal(history.length, 8);
  assert.ok(
    history
      .find((a) => a.action === 'reopened')
      .changes.some((c) => c.field === 'resolutionNotes' && c.previousValue === 'Restarted cache')
  );

  await t.test(
    'literal search, UTC boundaries, ownership and paginated priority sort',
    async () => {
      const list = async (filters) => (await call('get').query(filters).expect(200)).body.data;
      const boundary = new Date('2024-02-29T23:59:59.999Z');
      await Incident.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(id) },
        { $set: { title: 'Cache [v1].* failure', createdAt: boundary } }
      );
      const filtered = await list({
        search: '[V1].*',
        assignedTo: 'me',
        reportedBy: 'me',
        from: '2024-02-29',
        to: '2024-02-29',
      });
      assert.deepEqual(
        filtered.incidents.map((row) => row.id),
        [id]
      );
      assert.equal((await list({ from: '2024-03-01', search: '.*' })).pagination.totalItems, 0);
      await call('post', '', { ...payload, assignedTo: null, priority: 'P1' }).expect(201);
      assert.equal((await list({ assignedTo: 'unassigned' })).pagination.totalItems, 1);
      const sort = { sortBy: 'priority', order: 'asc', limit: 4 };
      const first = await list(sort);
      const second = await list({ ...sort, page: 2 });
      const combined = [...first.incidents, ...second.incidents];
      assert.equal(first.pagination.totalItems, 7);
      assert.equal(new Set(combined.map((row) => row.id)).size, 7);
      assert.deepEqual(
        combined.map((row) => row.priority),
        ['P1', current.priority, ...Array(5).fill('P3')]
      );
      const summary = await stats();
      assert.equal(summary.unassignedActive, 1);
      assert.equal(summary.activeAssignedToMe, 6);
      assert.equal(summary.byCategory.database, 7);
      assert.equal(summary.activeP1, current.priority === 'P1' ? 2 : 1);
    }
  );

  await t.test('cursor paging avoids repeats after inserts and breaks priority ties', async () => {
    const list = async (filters) => (await call('get').query(filters).expect(200)).body.data;
    const original = await list({ limit: 10 });
    const first = await list({ cursor: 'start', limit: 3 });
    await create().expect(201);
    const second = await list({ cursor: first.pagination.nextCursor, limit: 4 });
    assert.deepEqual([...first.incidents, ...second.incidents], original.incidents);
    assert.equal(second.pagination.nextCursor, null);
    const filters = { sortBy: 'priority', order: 'asc', search: 'cache' };
    const expected = await list(filters);
    const seen = [];
    let cursor = 'start';
    do {
      const page = await list({ ...filters, cursor, limit: 2 });
      seen.push(...page.incidents);
      assert.ok(seen.length <= expected.incidents.length);
      cursor = page.pagination.nextCursor;
    } while (cursor);
    assert.deepEqual(seen, expected.incidents);
    const summary = await stats();
    assert.equal(summary.total, 8);
    assert.equal(summary.recentIncidents[0].incidentNumber, 'INC-0008');
  });
});
