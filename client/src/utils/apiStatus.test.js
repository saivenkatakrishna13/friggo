import test from 'node:test';
import assert from 'node:assert/strict';
import { apiStatus } from './apiStatus.js';

const data = { data: { status: 'healthy', database: 'connected' } };

test('a cold start stays amber until the API confirms health', () => {
  assert.equal(apiStatus({ isPending: true }).label, 'Connecting…');
  assert.equal(apiStatus({ data }).label, 'API online');
});

test('a failed refresh overrides cached success and distinguishes database failures', () => {
  assert.equal(apiStatus({ data, error: { status: 503 } }).label, 'API degraded');
  assert.equal(apiStatus({ data, error: new Error() }).label, 'API offline');
  assert.equal(apiStatus({ data, isPaused: true }).label, 'API offline');
  assert.equal(apiStatus({ data: {} }).label, 'API offline');
});
