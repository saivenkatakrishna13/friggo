import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/incidentflow_test';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.JWT_EXPIRES_IN = '1h';

const { default: express } = await import('express');
const { createLoginRateLimiter, createRegistrationRateLimiter } =
  await import('../src/middleware/rateLimiter.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');

async function withServer(app, run) {
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await run(baseUrl);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

async function request(url, method = 'POST') {
  const response = await fetch(url, { method });
  const text = await response.text();

  return { response, text, body: JSON.parse(text) };
}

function createAuthTestApp({ loginLimiter, registrationLimiter }) {
  const app = express();

  app.get('/api/v1/health', (_req, res) => {
    res.status(200).json({
      success: true,
      message: 'IncidentFlow API is running',
      data: { status: 'healthy' },
    });
  });
  app.post('/api/v1/auth/login', loginLimiter, (_req, res) => {
    res.status(200).json({ success: true });
  });
  app.post('/api/v1/auth/register', registrationLimiter, (_req, res) => {
    res.status(200).json({ success: true });
  });
  app.use(errorHandler);

  return app;
}

test('login limiter allows 10 requests per IP and blocks the 11th with 429', async () => {
  const app = createAuthTestApp({
    loginLimiter: createLoginRateLimiter(),
    registrationLimiter: createRegistrationRateLimiter(),
  });

  await withServer(app, async (baseUrl) => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const { response, body } = await request(`${baseUrl}/api/v1/auth/login`);

      assert.equal(response.status, 200);
      assert.equal(body.success, true);
      assert.match(response.headers.get('ratelimit-policy') ?? '', /q=10; w=900/);
      assert.ok(response.headers.get('ratelimit'));
      assert.equal(response.headers.get('x-ratelimit-limit'), null);
      assert.equal(response.headers.get('x-ratelimit-remaining'), null);
      assert.equal(response.headers.get('x-ratelimit-reset'), null);
    }

    const { response, body } = await request(`${baseUrl}/api/v1/auth/login`);

    assert.equal(response.status, 429);
    assert.match(response.headers.get('content-type') ?? '', /application\/json/);
    assert.match(response.headers.get('ratelimit-policy') ?? '', /q=10; w=900/);
    assert.ok(response.headers.get('ratelimit'));
    assert.ok(response.headers.get('retry-after'));
    assert.equal(response.headers.get('x-ratelimit-limit'), null);
    assert.deepEqual(body, {
      success: false,
      message: 'Too many login attempts. Please try again later.',
      errors: [],
    });
  });
});

test('registration limiter allows 5 requests per IP and blocks the 6th with 429', async () => {
  const app = createAuthTestApp({
    loginLimiter: createLoginRateLimiter(),
    registrationLimiter: createRegistrationRateLimiter(),
  });

  await withServer(app, async (baseUrl) => {
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const { response, body } = await request(`${baseUrl}/api/v1/auth/register`);

      assert.equal(response.status, 200);
      assert.equal(body.success, true);
      assert.match(response.headers.get('ratelimit-policy') ?? '', /q=5; w=3600/);
      assert.ok(response.headers.get('ratelimit'));
      assert.equal(response.headers.get('x-ratelimit-limit'), null);
    }

    const { response, body } = await request(`${baseUrl}/api/v1/auth/register`);

    assert.equal(response.status, 429);
    assert.ok(response.headers.get('retry-after'));
    assert.deepEqual(body, {
      success: false,
      message: 'Too many registration attempts. Please try again later.',
      errors: [],
    });
  });
});

test('login and registration limits are independent', async () => {
  const app = createAuthTestApp({
    loginLimiter: createLoginRateLimiter(),
    registrationLimiter: createRegistrationRateLimiter(),
  });

  await withServer(app, async (baseUrl) => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const { response } = await request(`${baseUrl}/api/v1/auth/login`);
      assert.equal(response.status, 200);
    }

    const blockedLogin = await request(`${baseUrl}/api/v1/auth/login`);
    assert.equal(blockedLogin.response.status, 429);

    const allowedRegistration = await request(`${baseUrl}/api/v1/auth/register`);
    assert.equal(allowedRegistration.response.status, 200);
    assert.equal(allowedRegistration.body.success, true);
  });
});

test('separate limiter instances use independent stores', async () => {
  const firstLoginLimiter = createLoginRateLimiter();
  const secondLoginLimiter = createLoginRateLimiter();
  const app = express();

  app.post('/login-a', firstLoginLimiter, (_req, res) => {
    res.status(200).json({ success: true });
  });
  app.post('/login-b', secondLoginLimiter, (_req, res) => {
    res.status(200).json({ success: true });
  });
  app.use(errorHandler);

  await withServer(app, async (baseUrl) => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const { response } = await request(`${baseUrl}/login-a`);
      assert.equal(response.status, 200);
    }

    const blocked = await request(`${baseUrl}/login-a`);
    assert.equal(blocked.response.status, 429);

    const independent = await request(`${baseUrl}/login-b`);
    assert.equal(independent.response.status, 200);
    assert.equal(independent.body.success, true);
  });
});

test('the health endpoint is not affected by exhausted rate limits', async () => {
  const app = createAuthTestApp({
    loginLimiter: createLoginRateLimiter(),
    registrationLimiter: createRegistrationRateLimiter(),
  });

  await withServer(app, async (baseUrl) => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const { response } = await request(`${baseUrl}/api/v1/auth/login`);
      assert.equal(response.status, 200);
    }

    const blocked = await request(`${baseUrl}/api/v1/auth/login`);
    assert.equal(blocked.response.status, 429);

    const health = await request(`${baseUrl}/api/v1/health`, 'GET');

    assert.equal(health.response.status, 200);
    assert.equal(health.body.success, true);
    assert.equal(health.response.headers.get('ratelimit'), null);
    assert.equal(health.response.headers.get('ratelimit-policy'), null);
  });
});
