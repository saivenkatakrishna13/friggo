import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEngineerLabels, getEngineerId, getSafeIdSuffix } from './engineers.js';

const USERS = [
  { id: '64f00000000000000000000a', name: 'Owen Whitfield' },
  { id: '64f0000000000000111111ab', name: 'Alex Rivera' },
  { id: '64f0000000000000222222cd', name: 'Alex Rivera' },
];

test('unique display names stay unchanged', () => {
  const labels = buildEngineerLabels(USERS, null);
  assert.equal(labels.get(USERS[0].id).label, 'Owen Whitfield');
});

test('the current user is marked You', () => {
  const labels = buildEngineerLabels(USERS, USERS[0].id);
  const entry = labels.get(USERS[0].id);
  assert.equal(entry.isYou, true);
  assert.equal(entry.label, 'Owen Whitfield (You)');
  assert.equal(entry.suffix, '');
});

test('duplicate display names use the short safe ID suffix', () => {
  const labels = buildEngineerLabels(USERS, USERS[1].id);
  const first = labels.get(USERS[1].id);
  const second = labels.get(USERS[2].id);
  assert.equal(first.isYou, true);
  assert.equal(first.label, 'Alex Rivera (You) · #11AB');
  assert.equal(second.label, 'Alex Rivera · #22CD');
  assert.notEqual(first.label, second.label);
  assert.equal(first.label.includes('@'), false);
});

test('safe suffix keeps only letters and digits', () => {
  assert.equal(getSafeIdSuffix('abc-123-XY'), '23XY');
  assert.equal(getSafeIdSuffix(''), '');
  assert.equal(getSafeIdSuffix(null), '');
  assert.equal(getEngineerId({ _id: 'mongo-id' }), 'mongo-id');
  assert.equal(getEngineerId(null), null);
});
