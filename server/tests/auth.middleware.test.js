import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/incidentflow_test';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.JWT_EXPIRES_IN = '1h';

const { default: express } = await import('express');
const { default: request } = await import('supertest');
const { default: jwt } = await import('jsonwebtoken');
const { default: mongoose } = await import('mongoose');
const { default: User } = await import('../src/models/User.js');
const { generateAccessToken } = await import('../src/utils/token.js');
const { authenticate } = await import('../src/middleware/authenticate.js');
const { authorize } = await import('../src/middleware/authorize.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');

const TEST_SECRET = process.env.JWT_SECRET;
const OTHER_SECRET = crypto.randomBytes(32).toString('hex');
const USER_ID = '507f1f77bcf86cd799439011';
const JWT_ISSUER = 'incidentflow-api';
const JWT_AUDIENCE = 'incidentflow-client';

let restorers = [];

function stubFindById(implementation) {
  const original = User.findById;
  const calls = [];

  User.findById = function stubbedFindById(...args) {
    calls.push(args);
    return implementation(...args);
  };

  restorers.push(() => {
    User.findById = original;
  });

  return calls;
}

function createFakeUser(overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId(USER_ID),
    name: 'Sai Krishna',
    email: 'sai@example.com',
    role: 'engineer',
    isActive: true,
    createdAt: new Date('2026-01-02T03:04:05.000Z'),
    passwordHash: '$2b$12$LB5DKtm2FJ4XSov4p3.eFeZztTkw9wBTpNH3bdykxdk4xU3GoJGs6',
    ...overrides,
  };
}

function signCustomToken({
  subject = USER_ID,
  secret = TEST_SECRET,
  payload = {},
  options = {},
} = {}) {
  const signOptions = {
    algorithm: 'HS256',
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    subject,
    expiresIn: '1h',
    ...options,
  };

  for (const key of Object.keys(signOptions)) {
    if (signOptions[key] === undefined) {
      delete signOptions[key];
    }
  }

  return jwt.sign(payload, secret, signOptions);
}

const app = express();

app.get('/protected', authenticate, (req, res) => {
  res.json({ success: true, user: req.user });
});

app.get('/admin-only', authenticate, authorize('admin'), (req, res) => {
  res.json({ success: true, role: req.user.role });
});

app.get('/both-roles', authenticate, authorize('admin', 'engineer'), (req, res) => {
  res.json({ success: true, role: req.user.role });
});

app.get('/deny-default', authenticate, authorize(), (_req, res) => {
  res.json({ success: true });
});

app.get('/unsupported-role', authenticate, authorize('superuser'), (_req, res) => {
  res.json({ success: true });
});

app.get('/authorize-only', authorize('admin'), (_req, res) => {
  res.json({ success: true });
});

app.use(errorHandler);

afterEach(() => {
  for (const restore of restorers) {
    restore();
  }
  restorers = [];
});

test('authenticate accepts a valid Bearer token and attaches a safe req.user', async () => {
  const fakeUser = createFakeUser();
  const findByIdCalls = stubFindById(async () => fakeUser);
  const token = generateAccessToken(USER_ID);

  const response = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.user, {
    id: USER_ID,
    name: 'Sai Krishna',
    email: 'sai@example.com',
    role: 'engineer',
    createdAt: '2026-01-02T03:04:05.000Z',
  });
  assert.deepEqual(Object.keys(response.body.user).sort(), [
    'createdAt',
    'email',
    'id',
    'name',
    'role',
  ]);
  assert.deepEqual(findByIdCalls, [[USER_ID]]);
  assert.ok(!JSON.stringify(response.body).includes('passwordHash'));
});

test('authenticate rejects a missing authorization header with 401', async () => {
  const findByIdCalls = stubFindById(async () => createFakeUser());

  const response = await request(app).get('/protected');

  assert.equal(response.status, 401);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Authentication required',
    errors: [],
  });
  assert.equal(findByIdCalls.length, 0);
});

test('authenticate rejects an incorrect authorization scheme with 401', async () => {
  const findByIdCalls = stubFindById(async () => createFakeUser());
  const token = generateAccessToken(USER_ID);

  for (const header of [`Basic ${token}`, `Token ${token}`]) {
    const response = await request(app).get('/protected').set('Authorization', header);

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, 'Authentication required');
  }

  assert.equal(findByIdCalls.length, 0);
});

test('authenticate rejects an empty Bearer token with 401', async () => {
  const findByIdCalls = stubFindById(async () => createFakeUser());

  for (const header of ['Bearer', 'Bearer ', 'Bearer    ', 'bearer']) {
    const response = await request(app).get('/protected').set('Authorization', header);

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, 'Authentication required');
  }

  assert.equal(findByIdCalls.length, 0);
});

test('authenticate rejects malformed tokens with 401', async () => {
  const findByIdCalls = stubFindById(async () => createFakeUser());

  for (const token of ['not-a-jwt', 'header.payload.signature', 'a.b.c']) {
    const response = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);

    assert.equal(response.status, 401);
    assert.deepEqual(response.body, {
      success: false,
      message: 'Invalid or expired authentication token',
      errors: [],
    });
  }

  assert.equal(findByIdCalls.length, 0);
});

test('authenticate rejects an expired token with 401', async () => {
  const findByIdCalls = stubFindById(async () => createFakeUser());
  const expiredToken = signCustomToken({
    payload: { exp: Math.floor(Date.now() / 1000) - 60 },
    options: { expiresIn: undefined },
  });

  const response = await request(app)
    .get('/protected')
    .set('Authorization', `Bearer ${expiredToken}`);

  assert.equal(response.status, 401);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, 'Invalid or expired authentication token');
  assert.equal(findByIdCalls.length, 0);
});

test('authenticate rejects a token with an invalid signature with 401', async () => {
  const findByIdCalls = stubFindById(async () => createFakeUser());
  const token = signCustomToken({ secret: OTHER_SECRET });

  const response = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 401);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, 'Invalid or expired authentication token');
  assert.equal(findByIdCalls.length, 0);
});

test('authenticate rejects an invalid token subject with 401 before querying the database', async () => {
  const findByIdCalls = stubFindById(async () => createFakeUser());

  for (const subject of ['not-an-objectid', '507f1f77bcf86', 'zzzzzzzzzzzzzzzzzzzzzzzz']) {
    const token = signCustomToken({ subject });
    const response = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, 'Invalid or expired authentication token');
  }

  assert.equal(findByIdCalls.length, 0);
});

test('authenticate rejects a token for a nonexistent user with 401', async () => {
  stubFindById(async () => null);
  const token = generateAccessToken(USER_ID);

  const response = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 401);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Invalid or expired authentication token',
    errors: [],
  });
});

test('authenticate rejects an inactive user with 401', async () => {
  stubFindById(async () => createFakeUser({ isActive: false }));
  const token = generateAccessToken(USER_ID);

  const response = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 401);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Invalid or expired authentication token',
    errors: [],
  });
});

test('authenticate forwards database failures to the central error handler as 500', async () => {
  stubFindById(async () => {
    throw new Error('database connection lost: secret internal detail');
  });
  const token = generateAccessToken(USER_ID);

  const response = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 500);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Internal server error',
    errors: [],
  });
  const responseText = JSON.stringify(response.body);
  assert.ok(!responseText.includes('secret internal detail'));
  assert.ok(!responseText.includes('stack'));
});

test('authenticate uses the database role and ignores any role claim in the token', async () => {
  stubFindById(async () => createFakeUser({ role: 'engineer' }));
  const tokenWithRoleClaim = signCustomToken({ payload: { role: 'admin' } });

  const protectedResponse = await request(app)
    .get('/protected')
    .set('Authorization', `Bearer ${tokenWithRoleClaim}`);
  const adminResponse = await request(app)
    .get('/admin-only')
    .set('Authorization', `Bearer ${tokenWithRoleClaim}`);

  assert.equal(protectedResponse.status, 200);
  assert.equal(protectedResponse.body.user.role, 'engineer');
  assert.equal(adminResponse.status, 403);
});

test('authorize allows an admin on an admin-only route', async () => {
  stubFindById(async () => createFakeUser({ role: 'admin' }));
  const token = generateAccessToken(USER_ID);

  const response = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.role, 'admin');
});

test('authorize rejects an engineer from an admin-only route with 403', async () => {
  stubFindById(async () => createFakeUser({ role: 'engineer' }));
  const token = generateAccessToken(USER_ID);

  const response = await request(app).get('/admin-only').set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 403);
  assert.deepEqual(response.body, {
    success: false,
    message: 'You do not have permission to access this resource',
    errors: [],
  });
});

test('authorize allows both admin and engineer when both roles are configured', async () => {
  for (const role of ['admin', 'engineer']) {
    stubFindById(async () => createFakeUser({ role }));
    const token = generateAccessToken(USER_ID);

    const response = await request(app).get('/both-roles').set('Authorization', `Bearer ${token}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.role, role);
  }
});

test('authorize rejects a missing authentication context with 401', async () => {
  const response = await request(app).get('/authorize-only');

  assert.equal(response.status, 401);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Authentication required',
    errors: [],
  });
});

test('authorize denies access by default when no permitted role is supplied', async () => {
  stubFindById(async () => createFakeUser({ role: 'admin' }));
  const token = generateAccessToken(USER_ID);

  const response = await request(app).get('/deny-default').set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 403);
  assert.equal(response.body.success, false);
});

test('authorize denies access when the supplied role list has no supported role', async () => {
  stubFindById(async () => createFakeUser({ role: 'admin' }));
  const token = generateAccessToken(USER_ID);

  const response = await request(app)
    .get('/unsupported-role')
    .set('Authorization', `Bearer ${token}`);

  assert.equal(response.status, 403);
  assert.equal(response.body.success, false);
});
