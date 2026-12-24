import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOTION,
  counterValue,
  easeOutCubic,
  isCommandPaletteShortcut,
  staggerDelay,
} from './motion.js';

test('motion durations stay inside the documented ranges', () => {
  assert.ok(MOTION.press >= 100 && MOTION.press <= 160);
  assert.ok(MOTION.hover >= 150 && MOTION.hover <= 220);
  assert.ok(MOTION.dialog >= 200 && MOTION.dialog <= 300);
  assert.ok(MOTION.page >= 200 && MOTION.page <= 350);
  assert.ok(MOTION.chart >= 400 && MOTION.chart <= 700);
  assert.ok(MOTION.counter >= 500 && MOTION.counter <= 800);
});

test('easeOutCubic clamps progress and reaches the final value', () => {
  assert.equal(easeOutCubic(-1), 0);
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeOutCubic(2), 1);
  assert.ok(easeOutCubic(0.5) > 0.5);
});

test('counterValue moves from the previous value to the new value', () => {
  assert.equal(counterValue(0, 10, 0), 0);
  assert.equal(counterValue(0, 10, 1), 10);
  assert.equal(counterValue(4, 10, 1), 10);
  assert.equal(counterValue(0, 10, 0.5), 9);
  assert.equal(counterValue('bad', 3, 1), 3);
});

test('staggerDelay increases with index and stays capped', () => {
  assert.equal(staggerDelay(0), 0);
  assert.equal(staggerDelay(2, 40), 80);
  assert.equal(staggerDelay(99, 40, 200), 200);
  assert.equal(staggerDelay(-3), 0);
});

test('command palette shortcut is Cmd/Ctrl + K only', () => {
  assert.equal(isCommandPaletteShortcut({ key: 'k', metaKey: true }), true);
  assert.equal(isCommandPaletteShortcut({ key: 'K', ctrlKey: true }), true);
  assert.equal(isCommandPaletteShortcut({ key: 'k' }), false);
  assert.equal(isCommandPaletteShortcut({ key: 'j', metaKey: true }), false);
  assert.equal(isCommandPaletteShortcut({ key: 'k', metaKey: true, isComposing: true }), false);
  assert.equal(isCommandPaletteShortcut({ key: 'k', metaKey: true, altKey: true }), false);
  assert.equal(isCommandPaletteShortcut(null), false);
});

test('palette leaves reserved shortcuts and handled events alone', () => {
  const shortcut = { key: 'k', ctrlKey: true };
  assert.equal(isCommandPaletteShortcut({ ...shortcut, shiftKey: true }), false);
  assert.equal(isCommandPaletteShortcut({ ...shortcut, defaultPrevented: true }), false);
});
