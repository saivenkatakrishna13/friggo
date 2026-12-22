import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import jwt from 'jsonwebtoken';
import { ApiError } from '../src/utils/ApiError.js';

const execFileAsync = promisify(execFile);

const TEST_SECRET = crypto.randomBytes(32).toString('hex');
const OTHER_SECRET = crypto.randomBytes(32).toString('hex');
const TEST_USER_ID = '507f1f77bcf86cd799439011';
const JWT_ISSUER = 'incidentflow-api';
const JWT_AUDIENCE = 'incidentflow-client';
const SERVER_DIRECTORY = path.resolve(import.meta.dirname, '..');

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/incidentflow_test';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_SECRET = TEST_SECRET;
process.env.JWT_EXPIRES_IN = '1h';

const { generateAccessToken, verifyAccessToken } = await import('../src/utils/token.js');

function createCustomToken({ payload = {}, secret = TEST_SECRET, options = {} } = {}) {
  const signOptions = {
    algorithm: 'HS256',
    subject: TEST_USER_ID,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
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

function assertApiError(statusCode) {
  return (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.statusCode, statusCode);
    return true;
  };
}

async function runTokenScript(jwtSecret, operation, expiresIn = '1h') {
  const action =
    operation === 'generate'
      ? `console.log(generateAccessToken('${TEST_USER_ID}'));`
      : "verifyAccessToken('header.payload.signature');";
  const script = `
    import { generateAccessToken, verifyAccessToken } from './src/utils/token.js';
    try {
      ${action}
    } catch (error) {
      console.log(JSON.stringify({
        name: error.name,
        statusCode: error.statusCode,
        message: error.message,
      }));
    }
  `;

  const { stdout } = await execFileAsync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: SERVER_DIRECTORY,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      JWT_SECRET: jwtSecret,
      JWT_EXPIRES_IN: expiresIn,
    },
  });

  return stdout.trim();
}

async function expectConfigError(jwtSecret, operation = 'generate') {
  const output = await runTokenScript(jwtSecret, operation);

  assert.ok(output.startsWith('{'), 'Token operation should reject invalid configuration');
  return JSON.parse(output);
}

test('generateAccessToken creates a signed HS256 token', () => {
  const token = generateAccessToken(TEST_USER_ID);
  const decoded = jwt.decode(token, { complete: true });

  assert.equal(typeof token, 'string');
  assert.equal(token.split('.').length, 3);
  assert.equal(decoded.header.alg, 'HS256');
});

test('verifyAccessToken accepts a valid token and returns its payload', () => {
  const token = generateAccessToken(TEST_USER_ID);
  const payload = verifyAccessToken(token);

  assert.equal(payload.sub, TEST_USER_ID);
  assert.equal(payload.iss, JWT_ISSUER);
  assert.equal(payload.aud, JWT_AUDIENCE);
  assert.equal(typeof payload.iat, 'number');
  assert.equal(typeof payload.exp, 'number');
  assert.equal(payload.exp - payload.iat, 3600);
  assert.deepEqual(Object.keys(payload).sort(), ['aud', 'exp', 'iat', 'iss', 'sub']);
});

test('generateAccessToken rejects invalid user identifiers', async () => {
  for (const userId of ['', '   ', null, undefined, 123, {}]) {
    await assert.rejects(async () => generateAccessToken(userId), assertApiError(400));
  }
});

test('verifyAccessToken rejects an expired token', async () => {
  const expiredToken = createCustomToken({
    payload: { exp: Math.floor(Date.now() / 1000) - 60 },
    options: { expiresIn: undefined },
  });

  await assert.rejects(async () => verifyAccessToken(expiredToken), assertApiError(401));
});

test('verifyAccessToken rejects a token with an invalid signature', async () => {
  const token = createCustomToken({ secret: OTHER_SECRET });

  await assert.rejects(async () => verifyAccessToken(token), assertApiError(401));
});

test('verifyAccessToken rejects a malformed token', async () => {
  for (const token of ['not-a-jwt', 'header.payload.signature', 'a.b.c', '', null, 123]) {
    await assert.rejects(async () => verifyAccessToken(token), assertApiError(401));
  }
});

test('verifyAccessToken rejects a token with the wrong issuer', async () => {
  const token = createCustomToken({ options: { issuer: 'other-api' } });

  await assert.rejects(async () => verifyAccessToken(token), assertApiError(401));
});

test('verifyAccessToken rejects a token with the wrong audience', async () => {
  const token = createCustomToken({ options: { audience: 'other-client' } });

  await assert.rejects(async () => verifyAccessToken(token), assertApiError(401));
});

test('verifyAccessToken rejects an unsupported algorithm', async () => {
  const token = createCustomToken({ options: { algorithm: 'HS384' } });

  await assert.rejects(async () => verifyAccessToken(token), assertApiError(401));
});

test('verifyAccessToken rejects a token without an expiration claim', async () => {
  const token = createCustomToken({ options: { expiresIn: undefined } });

  await assert.rejects(async () => verifyAccessToken(token), assertApiError(401));
});

test('verifyAccessToken rejects a token without a subject claim', async () => {
  const token = createCustomToken({ options: { subject: undefined } });

  await assert.rejects(async () => verifyAccessToken(token), assertApiError(401));
});

test('token usage rejects a missing JWT_SECRET configuration', async () => {
  const generateError = await expectConfigError('', 'generate');
  const verifyError = await expectConfigError('', 'verify');

  for (const error of [generateError, verifyError]) {
    assert.equal(error.name, 'ApiError');
    assert.equal(error.statusCode, 500);
    assert.match(error.message, /not configured/i);
  }
});

test('token usage rejects an invalid JWT_SECRET configuration', async () => {
  const invalidSecrets = ['abcd', 'f'.repeat(62), 'z'.repeat(64)];

  for (const secret of invalidSecrets) {
    const error = await expectConfigError(secret, 'generate');

    assert.equal(error.name, 'ApiError');
    assert.equal(error.statusCode, 500);
    assert.match(error.message, /not configured/i);
    assert.ok(!error.message.includes(secret));
  }
});

test('JWT_EXPIRES_IN rejects sub-second and overflowing lifetimes', async () => {
  for (const lifetime of ['500ms', '9999999999999999d']) {
    const output = await runTokenScript(TEST_SECRET, 'generate', lifetime);
    assert.equal(JSON.parse(output).statusCode, 500);
  }
});

test('JWT_EXPIRES_IN configures token expiration and defaults to one hour', async () => {
  const customOutput = await runTokenScript(TEST_SECRET, 'generate', '5m');
  const defaultOutput = await runTokenScript(TEST_SECRET, 'generate', '');
  const customPayload = jwt.decode(customOutput);
  const defaultPayload = jwt.decode(defaultOutput);

  assert.equal(customPayload.exp - customPayload.iat, 300);
  assert.equal(defaultPayload.exp - defaultPayload.iat, 3600);
});
