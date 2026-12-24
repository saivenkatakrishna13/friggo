import test from 'node:test';
import assert from 'node:assert/strict';
import {
  approach,
  clamp,
  computeMagneticTarget,
  computeTiltTarget,
  isSettled,
  normalizePointer,
} from './pointerMath.js';

const RECT = { left: 100, top: 50, width: 200, height: 100 };

test('clamp keeps values inside the range and falls back to the minimum', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-2, 0, 3), 0);
  assert.equal(clamp(2, 0, 3), 2);
  assert.equal(clamp('bad', -4, 4), -4);
});

test('normalizePointer maps the rectangle edges and center', () => {
  assert.deepEqual(normalizePointer(100, 50, RECT), { x: -1, y: -1 });
  assert.deepEqual(normalizePointer(300, 150, RECT), { x: 1, y: 1 });
  assert.deepEqual(normalizePointer(200, 100, RECT), { x: 0, y: 0 });
});

test('normalizePointer clamps pointer positions outside the rectangle', () => {
  assert.deepEqual(normalizePointer(0, 999, RECT), { x: -1, y: 1 });
});

test('computeMagneticTarget stays within the maximum offset', () => {
  assert.deepEqual(computeMagneticTarget({ pointerX: 300, pointerY: 150, rect: RECT, max: 4 }), {
    x: 4,
    y: 4,
  });
  assert.deepEqual(computeMagneticTarget({ pointerX: 100, pointerY: 50, rect: RECT, max: 4 }), {
    x: -4,
    y: -4,
  });
  assert.deepEqual(computeMagneticTarget({ pointerX: 200, pointerY: 100, rect: RECT, max: 4 }), {
    x: 0,
    y: 0,
  });
});

test('computeMagneticTarget handles a zero maximum and a missing rectangle', () => {
  assert.deepEqual(computeMagneticTarget({ pointerX: 300, pointerY: 150, rect: RECT, max: 0 }), {
    x: 0,
    y: 0,
  });
  const result = computeMagneticTarget({ pointerX: 10, pointerY: 10, rect: null });
  assert.equal(result.x, 0);
  assert.equal(result.y, 0);
});

test('computeTiltTarget tilts toward the pointer within 5 degrees', () => {
  const right = computeTiltTarget({ pointerX: 300, pointerY: 100, rect: RECT });
  assert.equal(right.rotateY, 3.6);
  assert.equal(right.rotateX, 0);
  assert.equal(right.depthX, -5);

  const topLeft = computeTiltTarget({ pointerX: 100, pointerY: 50, rect: RECT });
  assert.equal(topLeft.rotateX, 3.6);
  assert.equal(topLeft.rotateY, -3.6);
  assert.equal(topLeft.depthX, 5);
  assert.equal(topLeft.depthY, 5);
  assert.ok(Math.abs(topLeft.rotateX) <= 5);
  assert.ok(Math.abs(topLeft.rotateY) <= 5);
});

test('approach moves toward the target and never overshoots it', () => {
  const near = approach(0, 100, 0.016, 10);
  assert.ok(near > 0 && near < 100);
  const far = approach(0, 100, 10, 10);
  assert.ok(far <= 100);
  assert.ok(far > 99.9);
  assert.equal(approach(50, 50, 0.016, 10), 50);
  assert.equal(approach('bad', 10, 0, 10), 0);
});

test('isSettled reports values inside the epsilon threshold', () => {
  assert.equal(isSettled(0.02, 0, 0.05), true);
  assert.equal(isSettled(0.2, 0, 0.05), false);
  assert.equal(isSettled(1.5, 1.5), true);
});
