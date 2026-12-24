/**
 * Pure pointer helpers for spotlight, tilt and magnetic effects.
 * Keeping the math separate makes the behavior predictable and testable.
 */

export function clamp(value, min, max) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return min;
  }
  return Math.min(max, Math.max(min, numeric));
}

/**
 * Normalized pointer position inside a rectangle: -1 at the left/top edge,
 * 0 at the center and 1 at the right/bottom edge.
 */
export function normalizePointer(pointerX, pointerY, rect) {
  if (!rect) {
    return { x: 0, y: 0 };
  }
  const width = rect.width || 1;
  const height = rect.height || 1;
  return {
    x: clamp(((pointerX - rect.left) / width) * 2 - 1, -1, 1),
    y: clamp(((pointerY - rect.top) / height) * 2 - 1, -1, 1),
  };
}

/**
 * Target movement for a magnetic button. The button moves a few pixels
 * toward the pointer, never more than `max` pixels from its resting spot.
 */
export function computeMagneticTarget({ pointerX, pointerY, rect, max = 4 }) {
  const { x, y } = normalizePointer(pointerX, pointerY, rect);
  const limit = Math.max(0, Number(max) || 0);
  return {
    x: Math.round(x * limit * 100) / 100,
    y: Math.round(y * limit * 100) / 100,
  };
}

/**
 * Subtle card tilt and illustration depth for a pointer over a card.
 * Rotation stays small (3-5 degrees) so text remains stable.
 */
export function computeTiltTarget({ pointerX, pointerY, rect, maxTilt = 3.6, maxDepth = 5 }) {
  const { x, y } = normalizePointer(pointerX, pointerY, rect);
  const tilt = Math.max(0, Number(maxTilt) || 0);
  const depth = Math.max(0, Number(maxDepth) || 0);
  const round = (value) => {
    const rounded = Math.round(value * 100) / 100;
    return Object.is(rounded, -0) ? 0 : rounded;
  };
  return {
    rotateX: round(-y * tilt),
    rotateY: round(x * tilt),
    depthX: round(-x * depth),
    depthY: round(-y * depth),
  };
}

/**
 * Exponential smoothing step. `responsiveness` is higher for faster motion.
 * The result is frame-rate independent and never overshoots the target.
 */
export function approach(current, target, dt, responsiveness = 12) {
  const from = Number.isFinite(Number(current)) ? Number(current) : 0;
  const to = Number.isFinite(Number(target)) ? Number(target) : 0;
  const step = Math.max(0, Number(dt) || 0);
  const rate = Math.max(0, Number(responsiveness) || 0);
  const factor = 1 - Math.exp(-step * rate);
  return from + (to - from) * factor;
}

export function isSettled(current, target, epsilon = 0.05) {
  return Math.abs(Number(current) - Number(target)) <= epsilon;
}
