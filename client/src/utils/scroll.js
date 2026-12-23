const SCROLL_POSITION_TOP = 0;

/**
 * Decide whether a client navigation should start at the top of the page.
 *
 * - A new page (pathname change) starts at the top.
 * - Search-only updates keep the current position, so search, filters and
 *   activity pagination never jump.
 * - Browser Back and Forward (POP) keep the browser's own scroll restore.
 * - Anchor links keep their own scroll target.
 */
export function shouldResetScroll({ navigationType, pathname, previousPathname, hash }) {
  if (navigationType === 'POP') {
    return false;
  }
  if (hash) {
    return false;
  }
  if (!previousPathname || previousPathname === pathname) {
    return false;
  }
  return true;
}

/**
 * Jump to the top without smooth scrolling, even when the document sets
 * `scroll-behavior: smooth`.
 */
export function scrollToTop(targetWindow = typeof window === 'undefined' ? null : window) {
  if (!targetWindow || typeof targetWindow.scrollTo !== 'function') {
    return;
  }

  const root = targetWindow.document?.documentElement;
  const previousBehavior = root?.style.scrollBehavior ?? '';
  if (root) {
    root.style.scrollBehavior = 'auto';
  }

  targetWindow.scrollTo(SCROLL_POSITION_TOP, SCROLL_POSITION_TOP);

  if (root) {
    root.style.scrollBehavior = previousBehavior;
  }
}
