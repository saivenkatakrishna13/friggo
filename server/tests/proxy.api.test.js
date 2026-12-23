import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/incidentflow_test';
process.env.TRUST_PROXY_HOPS = '1';
const { default: app } = await import('../src/app.js');

test('one trusted hop separates login quotas by the rightmost forwarded address', async () => {
  assert.equal(app.get('trust proxy'), 1);
  const attempt = (forwarded) =>
    request(app).post('/api/v1/auth/login').set('X-Forwarded-For', forwarded).send({});
  for (let i = 1; i <= 10; i++) {
    await attempt(`192.0.2.${i}, 198.51.100.1`).expect(400);
  }
  await attempt('192.0.2.11, 198.51.100.1').expect(429);
  await attempt('198.51.100.2').expect(400);
});

test('direct access defaults to zero trusted hops', async (t) => {
  const read = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (path, ...args) =>
    String(path).endsWith('/.env') ? '' : read(path, ...args)
  );
  delete process.env.TRUST_PROXY_HOPS;
  const { default: config } = await import('../src/config/env.js?direct');
  assert.equal(config.trustProxyHops, 0);
});

test('the API refuses unrestricted proxy trust', async () => {
  process.env.TRUST_PROXY_HOPS = 'true';
  await assert.rejects(import('../src/config/env.js?invalid'), /TRUST_PROXY_HOPS/);
});
