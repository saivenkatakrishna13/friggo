import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/incidentflow_test';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.JWT_EXPIRES_IN = '1h';

const { default: request } = await import('supertest');
const { default: app } = await import('../src/app.js');

const INVALID_LOGIN = { email: 'not-an-email', password: '' };
const INVALID_REGISTRATION = { name: '', email: 'not-an-email', password: 'short' };

test('login rate limiter is applied to POST /api/v1/auth/login and blocks the 11th request', async () => {
  for (let attempt = 1; attempt <= 10; attempt += 1) {
    const response = await request(app).post('/api/v1/auth/login').send(INVALID_LOGIN);

    assert.equal(response.status, 400);
    assert.match(response.headers['ratelimit-policy'] ?? '', /q=10; w=900/);
    assert.ok(response.headers.ratelimit);
  }

  const blocked = await request(app).post('/api/v1/auth/login').send(INVALID_LOGIN);

  assert.equal(blocked.status, 429);
  assert.deepEqual(blocked.body, {
    success: false,
    message: 'Too many login attempts. Please try again later.',
    errors: [],
  });
  assert.ok(blocked.headers['retry-after']);
});

test('registration rate limiter is applied to POST /api/v1/auth/register and blocks the 6th request', async () => {
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const response = await request(app).post('/api/v1/auth/register').send(INVALID_REGISTRATION);

    assert.equal(response.status, 400);
    assert.match(response.headers['ratelimit-policy'] ?? '', /q=5; w=3600/);
    assert.ok(response.headers.ratelimit);
  }

  const blocked = await request(app).post('/api/v1/auth/register').send(INVALID_REGISTRATION);

  assert.equal(blocked.status, 429);
  assert.deepEqual(blocked.body, {
    success: false,
    message: 'Too many registration attempts. Please try again later.',
    errors: [],
  });
  assert.ok(blocked.headers['retry-after']);
});

test('the existing health endpoint is not affected by exhausted auth rate limits', async () => {
  const health = await request(app).get('/api/v1/health');

  assert.equal(health.status, 503);
  assert.notEqual(health.status, 429);
  assert.equal(health.headers.ratelimit, undefined);
  assert.equal(health.headers['ratelimit-policy'], undefined);
  assert.equal(health.headers['retry-after'], undefined);
  assert.equal(health.body.success, false);
  assert.match(health.body.message, /Database is disconnected/);
});
