import test, { afterEach, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/incidentflow_test';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.JWT_EXPIRES_IN = '1h';

const execFileAsync = promisify(execFile);
const SERVER_DIRECTORY = path.resolve(import.meta.dirname, '..');

const { default: request } = await import('supertest');
const { default: express } = await import('express');
const { createAuthRouter } = await import('../src/routes/auth.routes.js');
const { createLoginRateLimiter, createRegistrationRateLimiter } =
  await import('../src/middleware/rateLimiter.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');
const { notFound } = await import('../src/middleware/notFound.js');
const { default: User } = await import('../src/models/User.js');
const { default: mongoose } = await import('mongoose');
const { default: bcrypt } = await import('bcryptjs');
const { comparePassword } = await import('../src/utils/password.js');
const { generateAccessToken, verifyAccessToken } = await import('../src/utils/token.js');

const VALID_REGISTRATION = {
  name: 'Sai Krishna',
  email: 'sai@example.com',
  password: 'ExamplePassword123',
};

const BCRYPT_COST_12_PATTERN = /^\$2[aby]\$12\$/;

let fixtureHash = '';
let restorers = [];

/**
 * Build an isolated API app for one test. It uses the same routes, validation,
 * authentication and production rate-limit values, with fresh in-memory
 * limiter stores so test cases do not consume each other's quota.
 */
function createTestApp() {
  const testApp = express();

  testApp.use(express.json());
  testApp.use(
    '/api/v1/auth',
    createAuthRouter({
      registrationLimiter: createRegistrationRateLimiter(),
      loginLimiter: createLoginRateLimiter(),
    })
  );
  testApp.use(notFound);
  testApp.use(errorHandler);

  return testApp;
}

function stubModelMethod(methodName, implementation) {
  const original = User[methodName];
  const calls = [];

  User[methodName] = function stubbedModelMethod(...args) {
    calls.push(args);
    return implementation(...args);
  };

  const restore = () => {
    User[methodName] = original;
  };

  restorers.push(restore);

  return { calls, restore };
}

function createFakeUser(overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439011'),
    name: 'Sai Krishna',
    email: 'sai@example.com',
    role: 'engineer',
    isActive: true,
    createdAt: new Date('2026-01-02T03:04:05.000Z'),
    passwordHash: fixtureHash,
    ...overrides,
  };
}

function stubFindOneResult(user) {
  const state = { findOneArgs: [], selectArgs: [] };

  stubModelMethod('findOne', (...args) => {
    state.findOneArgs.push(args);
    return {
      select: async (projection) => {
        state.selectArgs.push(projection);
        return user;
      },
    };
  });

  return state;
}

before(async () => {
  fixtureHash = await bcrypt.hash(VALID_REGISTRATION.password, 4);
});

afterEach(() => {
  for (const restore of restorers) {
    restore();
  }
  restorers = [];
});

test('POST /api/v1/auth/register creates a valid account with 201 and a safe response', async () => {
  const fakeUser = createFakeUser();
  const existsStub = stubModelMethod('exists', async () => null);
  let createdPayload = null;

  stubModelMethod('create', async (payload) => {
    fakeUser._id = payload._id;
    createdPayload = payload;
    return fakeUser;
  });

  const response = await request(createTestApp()).post('/api/v1/auth/register').send({
    name: '  Sai Krishna  ',
    email: '  SAI@Example.COM ',
    password: VALID_REGISTRATION.password,
  });

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, 'Account created successfully');
  assert.deepEqual(Object.keys(response.body.data).sort(), ['accessToken', 'user']);
  assert.deepEqual(Object.keys(response.body.data.user).sort(), [
    'createdAt',
    'email',
    'id',
    'name',
    'role',
  ]);
  assert.deepEqual(response.body.data.user, {
    id: fakeUser._id.toString(),
    name: 'Sai Krishna',
    email: 'sai@example.com',
    role: 'engineer',
    createdAt: '2026-01-02T03:04:05.000Z',
  });
  assert.equal(existsStub.calls.length, 1);
  assert.deepEqual(existsStub.calls[0][0], { email: 'sai@example.com' });
  assert.ok(createdPayload);
  assert.equal(createdPayload.email, 'sai@example.com');
  assert.equal(createdPayload.role, 'engineer');
  assert.equal(createdPayload.isActive, true);

  const tokenPayload = verifyAccessToken(response.body.data.accessToken);
  assert.equal(tokenPayload.sub, fakeUser._id.toString());

  const responseText = JSON.stringify(response.body);
  assert.ok(!responseText.includes('passwordHash'));
  assert.ok(!responseText.includes(fixtureHash));
  assert.ok(!responseText.includes(VALID_REGISTRATION.password));
});

test('POST /api/v1/auth/register always assigns the engineer role', async () => {
  const fakeUser = createFakeUser();
  stubModelMethod('exists', async () => null);
  let createdPayload = null;

  stubModelMethod('create', async (payload) => {
    createdPayload = payload;
    return fakeUser;
  });

  const response = await request(createTestApp())
    .post('/api/v1/auth/register')
    .send(VALID_REGISTRATION);

  assert.equal(response.status, 201);
  assert.equal(createdPayload.role, 'engineer');
  assert.equal(response.body.data.user.role, 'engineer');
});

test('POST /api/v1/auth/register hashes the password before saving it', async () => {
  const fakeUser = createFakeUser();
  stubModelMethod('exists', async () => null);
  let createdPayload = null;

  stubModelMethod('create', async (payload) => {
    createdPayload = payload;
    return fakeUser;
  });

  const response = await request(createTestApp())
    .post('/api/v1/auth/register')
    .send(VALID_REGISTRATION);

  assert.equal(response.status, 201);
  assert.notEqual(createdPayload.passwordHash, VALID_REGISTRATION.password);
  assert.match(createdPayload.passwordHash, BCRYPT_COST_12_PATTERN);
  assert.equal(
    await comparePassword(VALID_REGISTRATION.password, createdPayload.passwordHash),
    true
  );
  assert.equal('password' in createdPayload, false);
});

test('POST /api/v1/auth/register rejects an invalid email with 400', async () => {
  const findStub = stubModelMethod('exists', async () => null);

  const response = await request(createTestApp())
    .post('/api/v1/auth/register')
    .send({ ...VALID_REGISTRATION, email: 'not-an-email' });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, 'Validation failed');
  assert.ok(response.body.errors.some((error) => error.field === 'email'));
  assert.equal(findStub.calls.length, 0);
});

test('POST /api/v1/auth/register rejects missing fields with 400', async () => {
  const response = await request(createTestApp()).post('/api/v1/auth/register').send({});

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, 'Validation failed');

  const fields = response.body.errors.map((error) => error.field);
  assert.ok(fields.includes('name'));
  assert.ok(fields.includes('email'));
  assert.ok(fields.includes('password'));
});

test('POST /api/v1/auth/register rejects a short password with 400', async () => {
  const response = await request(createTestApp())
    .post('/api/v1/auth/register')
    .send({ ...VALID_REGISTRATION, password: 'short12' });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.ok(response.body.errors.some((error) => error.field === 'password'));
});

test('POST /api/v1/auth/register rejects a password over 72 bytes with 400', async () => {
  const response = await request(createTestApp())
    .post('/api/v1/auth/register')
    .send({ ...VALID_REGISTRATION, password: 'a'.repeat(73) });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.ok(response.body.errors.some((error) => error.field === 'password'));
});

test('POST /api/v1/auth/register rejects a duplicate email with 409 and does not create a user', async () => {
  stubModelMethod('exists', async () => ({ _id: 'existing' }));
  const createStub = stubModelMethod('create', async () => {
    throw new Error('create must not be called for a duplicate email');
  });

  const response = await request(createTestApp())
    .post('/api/v1/auth/register')
    .send(VALID_REGISTRATION);

  assert.equal(response.status, 409);
  assert.deepEqual(response.body, {
    success: false,
    message: 'An account with this email already exists',
    errors: [],
  });
  assert.equal(createStub.calls.length, 0);
});

test('POST /api/v1/auth/register handles a duplicate key race condition with 409', async () => {
  stubModelMethod('exists', async () => null);
  const createStub = stubModelMethod('create', async () => {
    const error = new Error('E11000 duplicate key error collection: users');
    error.code = 11000;
    throw error;
  });

  const response = await request(createTestApp())
    .post('/api/v1/auth/register')
    .send(VALID_REGISTRATION);

  assert.equal(response.status, 409);
  assert.deepEqual(response.body, {
    success: false,
    message: 'An account with this email already exists',
    errors: [],
  });
  assert.equal(createStub.calls.length, 1);
  assert.ok(!JSON.stringify(response.body).includes('E11000'));
});

test('POST /api/v1/auth/register rejects role injection with 400', async () => {
  const existsStub = stubModelMethod('exists', async () => null);

  const response = await request(createTestApp())
    .post('/api/v1/auth/register')
    .send({ ...VALID_REGISTRATION, role: 'admin' });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.deepEqual(response.body.errors, [
    { field: 'role', message: 'Unknown field is not allowed' },
  ]);
  assert.equal(existsStub.calls.length, 0);
});

test('POST /api/v1/auth/register rejects isActive injection with 400', async () => {
  const existsStub = stubModelMethod('exists', async () => null);

  const response = await request(createTestApp())
    .post('/api/v1/auth/register')
    .send({ ...VALID_REGISTRATION, isActive: false });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.deepEqual(response.body.errors, [
    { field: 'isActive', message: 'Unknown field is not allowed' },
  ]);
  assert.equal(existsStub.calls.length, 0);
});

test('POST /api/v1/auth/register rejects unexpected fields with 400', async () => {
  const existsStub = stubModelMethod('exists', async () => null);

  const response = await request(createTestApp())
    .post('/api/v1/auth/register')
    .send({ ...VALID_REGISTRATION, passwordHash: fixtureHash });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.deepEqual(response.body.errors, [
    { field: 'passwordHash', message: 'Unknown field is not allowed' },
  ]);
  assert.equal(existsStub.calls.length, 0);
});

test('POST /api/v1/auth/register does not create an account when JWT configuration is missing', async () => {
  const script = `
    import User from './src/models/User.js';
    let existsCalled = false;
    let createCalled = false;
    User.exists = async () => {
      existsCalled = true;
      return null;
    };
    User.create = async () => {
      createCalled = true;
      return {};
    };
    const { registerUser } = await import('./src/services/auth.service.js');
    try {
      await registerUser(${JSON.stringify(VALID_REGISTRATION)});
      console.log(JSON.stringify({ ok: true, existsCalled, createCalled }));
    } catch (error) {
      console.log(JSON.stringify({
        name: error.name,
        statusCode: error.statusCode,
        message: error.message,
        existsCalled,
        createCalled,
      }));
    }
  `;

  const { stdout } = await execFileAsync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: SERVER_DIRECTORY,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      JWT_SECRET: '',
      JWT_EXPIRES_IN: '1h',
    },
  });

  const result = JSON.parse(stdout.trim());

  assert.equal(result.name, 'ApiError');
  assert.equal(result.statusCode, 500);
  assert.match(result.message, /not configured/i);
  assert.equal(result.existsCalled, false);
  assert.equal(result.createCalled, false);
});

test('POST /api/v1/auth/login accepts normalized email, selects passwordHash and returns a valid token', async () => {
  const fakeUser = createFakeUser();
  const state = stubFindOneResult(fakeUser);

  const response = await request(createTestApp()).post('/api/v1/auth/login').send({
    email: '  SAI@Example.COM ',
    password: VALID_REGISTRATION.password,
  });

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, 'Login successful');
  assert.deepEqual(Object.keys(response.body.data).sort(), ['accessToken', 'user']);
  assert.deepEqual(response.body.data.user, {
    id: fakeUser._id.toString(),
    name: 'Sai Krishna',
    email: 'sai@example.com',
    role: 'engineer',
    createdAt: '2026-01-02T03:04:05.000Z',
  });
  assert.deepEqual(state.findOneArgs[0][0], { email: 'sai@example.com' });
  assert.deepEqual(state.selectArgs, ['+passwordHash']);

  const tokenPayload = verifyAccessToken(response.body.data.accessToken);
  assert.equal(tokenPayload.sub, fakeUser._id.toString());

  const responseText = JSON.stringify(response.body);
  assert.ok(!responseText.includes('passwordHash'));
  assert.ok(!responseText.includes(fixtureHash));
  assert.ok(!responseText.includes(VALID_REGISTRATION.password));
});

test('POST /api/v1/auth/login rejects an incorrect password with a generic 401', async () => {
  stubFindOneResult(createFakeUser());

  const response = await request(createTestApp())
    .post('/api/v1/auth/login')
    .send({ email: VALID_REGISTRATION.email, password: 'WrongPassword123' });

  assert.equal(response.status, 401);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Invalid email or password',
    errors: [],
  });
});

test('POST /api/v1/auth/login rejects a nonexistent email with the same generic 401', async () => {
  stubFindOneResult(null);

  const response = await request(createTestApp())
    .post('/api/v1/auth/login')
    .send({ email: 'nobody@example.com', password: VALID_REGISTRATION.password });

  assert.equal(response.status, 401);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Invalid email or password',
    errors: [],
  });
});

test('POST /api/v1/auth/login rejects an inactive account with the same generic 401', async () => {
  stubFindOneResult(createFakeUser({ isActive: false }));

  const response = await request(createTestApp())
    .post('/api/v1/auth/login')
    .send({ email: VALID_REGISTRATION.email, password: VALID_REGISTRATION.password });

  assert.equal(response.status, 401);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Invalid email or password',
    errors: [],
  });
});

test('POST /api/v1/auth/login rejects an invalid request body with 400', async () => {
  const findStub = stubModelMethod('findOne', async () => {
    throw new Error('findOne must not be called for an invalid body');
  });

  const response = await request(createTestApp())
    .post('/api/v1/auth/login')
    .send({ email: 'not-an-email', password: '', role: 'admin' });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, 'Validation failed');

  const fields = response.body.errors.map((error) => error.field);
  assert.ok(fields.includes('email'));
  assert.ok(fields.includes('password'));
  assert.ok(fields.includes('role'));
  assert.equal(findStub.calls.length, 0);
});

test('GET /api/v1/auth/me returns the safe profile of the authenticated user', async () => {
  const fakeUser = createFakeUser({ role: 'admin' });
  const findByIdStub = stubModelMethod('findById', async () => fakeUser);
  const accessToken = generateAccessToken(fakeUser._id.toString());

  const response = await request(createTestApp())
    .get('/api/v1/auth/me')
    .set('Authorization', `Bearer ${accessToken}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.message, 'User profile retrieved successfully');
  assert.deepEqual(Object.keys(response.body.data), ['user']);
  assert.deepEqual(response.body.data.user, {
    id: fakeUser._id.toString(),
    name: 'Sai Krishna',
    email: 'sai@example.com',
    role: 'admin',
    createdAt: '2026-01-02T03:04:05.000Z',
  });
  assert.equal(findByIdStub.calls.length, 1);
  assert.deepEqual(findByIdStub.calls[0], [fakeUser._id.toString()]);
  assert.ok(!JSON.stringify(response.body).includes('passwordHash'));
  assert.ok(!JSON.stringify(response.body).includes(fixtureHash));
  assert.ok(!('accessToken' in response.body.data));
});

test('GET /api/v1/auth/me rejects an unauthenticated request with 401', async () => {
  const findByIdStub = stubModelMethod('findById', async () => createFakeUser());

  const response = await request(createTestApp()).get('/api/v1/auth/me');

  assert.equal(response.status, 401);
  assert.deepEqual(response.body, {
    success: false,
    message: 'Authentication required',
    errors: [],
  });
  assert.equal(findByIdStub.calls.length, 0);
});
