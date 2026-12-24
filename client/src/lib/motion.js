/**
 * Shared motion tokens and pure helpers. The visual motion language uses CSS
 * transitions and keyframes; these values keep timings consistent between
 * JavaScript and CSS.
 */
export const MOTION = Object.freeze({
  press: 120,
  hover: 180,
  menu: 180,
  dialog: 240,
  page: 280,
  chart: 560,
  counter: 650,
});

export const EASING = Object.freeze({
  out: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  inOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
});

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * True when the browser can report the current reduced-motion preference.
 */
export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export function clamp01(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  return Math.min(1, Math.max(0, numeric));
}

/**
 * Ease-out curve for counters and progress values.
 */
export function easeOutCubic(progress) {
  const t = clamp01(progress);
  return 1 - (1 - t) ** 3;
}

/**
 * Value shown during a counter animation from `from` to `to`.
 */
export function counterValue(from, to, progress) {
  const start = Number.isFinite(Number(from)) ? Number(from) : 0;
  const end = Number.isFinite(Number(to)) ? Number(to) : 0;
  return Math.round(start + (end - start) * easeOutCubic(progress));
}

/**
 * Small increasing delay for list and grid entrance animations.
 */
export function staggerDelay(index, step = 35, max = 210) {
  const position = Number.isFinite(Number(index)) && Number(index) > 0 ? Math.floor(index) : 0;
  return Math.min(max, position * step);
}

/**
 * True when a keyboard event is the command palette shortcut (Cmd/Ctrl + K).
 */
export function isCommandPaletteShortcut(event) {
  if (!event || event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) {
    return false;
  }
  return Boolean(event.metaKey || event.ctrlKey) && String(event.key).toLowerCase() === 'k';
}
