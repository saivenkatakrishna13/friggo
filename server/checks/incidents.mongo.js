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
});
