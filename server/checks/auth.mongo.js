import { randomBytes, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';

test('registration, login and account deactivation with local MongoDB', async () => {
  const dbName = 'incidentflow_test_' + randomUUID().replaceAll('-', '');
  const uri = 'mongodb://127.0.0.1:27017/' + dbName;
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI = uri;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.JWT_EXPIRES_IN = '1h';
  const { default: app } = await import('../src/app.js');
  const { default: User } = await import('../src/models/User.js');
  const api = request(app);
  const credentials = { email: 'tester@example.com', password: randomBytes(18).toString('hex') };
  const register = () =>
    api.post('/api/v1/auth/register').send({ name: 'Test Engineer', ...credentials });
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000, directConnection: true });
  try {
    await User.init();
    const results = await Promise.all([register(), register()]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    const account = results.find((r) => r.status === 201).body.data;
    assert.equal(account.user.role, 'engineer');
    assert.equal(await User.countDocuments(), 1);
    const stored = await User.findById(account.user.id).select('+passwordHash');
    assert.ok(stored.passwordHash.startsWith('$2') && stored.passwordHash !== credentials.password);
    const profile = (token) => api.get('/api/v1/auth/me').set('Authorization', 'Bearer ' + token);
    assert.deepEqual((await profile(account.accessToken).expect(200)).body.data.user, account.user);
    const login = () => api.post('/api/v1/auth/login').send(credentials);
    const session = (await login().expect(200)).body.data;
    assert.deepEqual(session.user, account.user);
    assert.equal('passwordHash' in session.user, false);
    stored.isActive = false;
    await stored.save();
    await profile(session.accessToken).expect(401);
    await login().expect(401);
  } finally {
    try {
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  }
});
