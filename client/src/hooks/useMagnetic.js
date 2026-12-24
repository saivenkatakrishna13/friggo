import { useEffect, useRef } from 'react';
import { approach, computeMagneticTarget, isSettled } from '@/utils/pointerMath';

const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Subtle magnetic pull for public call-to-action buttons. The wrapper moves
 * at most `max` pixels toward the pointer and the icon moves slightly more.
 * Pointer handlers write CSS custom properties in a rAF loop and never update
 * React state. Disabled for touch devices and reduced motion.
 */
export function useMagnetic({ max = 4, iconMax = 6 } = {}) {
  const ref = useRef(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof window === 'undefined') {
      return undefined;
    }

    const fineQuery = window.matchMedia(FINE_POINTER_QUERY);
    const motionQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    const iconRatio = max > 0 ? Math.min(2, Math.max(1, iconMax / max)) : 1;

    let frameId = null;
    let lastTime = null;
    let rect = null;
    let rectDirty = true;
    let active = false;
    let activeAttr = null;
    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };

    function canUse() {
      return fineQuery.matches && !motionQuery.matches;
    }

    function setActiveAttr(value) {
      if (activeAttr === value) {
        return;
      }
      activeAttr = value;
      if (value) {
        element.setAttribute('data-magnetic-active', 'true');
      } else {
        element.removeAttribute('data-magnetic-active');
      }
    }

    function writeVars() {
      element.style.setProperty('--mag-x', `${current.x.toFixed(2)}px`);
      element.style.setProperty('--mag-y', `${current.y.toFixed(2)}px`);
      element.style.setProperty('--mag-icon-x', `${(current.x * iconRatio).toFixed(2)}px`);
      element.style.setProperty('--mag-icon-y', `${(current.y * iconRatio).toFixed(2)}px`);
    }

    function stopLoop() {
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
        frameId = null;
      }
      lastTime = null;
    }

    function reset() {
      stopLoop();
      active = false;
      target.x = 0;
      target.y = 0;
      current.x = 0;
      current.y = 0;
      ['--mag-x', '--mag-y', '--mag-icon-x', '--mag-icon-y'].forEach((name) =>
        element.style.removeProperty(name)
      );
      setActiveAttr(false);
    }

    function schedule() {
      if (frameId === null) {
        lastTime = null;
        frameId = window.requestAnimationFrame(tick);
      }
    }

    function tick(time) {
      frameId = null;
      const delta = lastTime === null ? 0.016 : Math.min(0.05, (time - lastTime) / 1000);
      lastTime = time;
      const rate = active ? 16 : 11;
      current.x = approach(current.x, target.x, delta, rate);
      current.y = approach(current.y, target.y, delta, rate);
      writeVars();

      if (isSettled(current.x, target.x, 0.03) && isSettled(current.y, target.y, 0.03)) {
        if (!active) {
          reset();
        } else {
          lastTime = null;
        }
        return;
      }
      frameId = window.requestAnimationFrame(tick);
    }

    function markRectDirty() {
      rectDirty = true;
    }

    function handlePointerMove(event) {
      if (event.pointerType && event.pointerType !== 'mouse') {
        return;
      }
      if (!canUse()) {
        return;
      }
      if (!rect || rectDirty) {
        rect = element.getBoundingClientRect();
        rectDirty = false;
      }
      if (!rect.width || !rect.height) {
        return;
      }
      const next = computeMagneticTarget({
        pointerX: event.clientX,
        pointerY: event.clientY,
        rect,
        max,
      });
      active = true;
      target.x = next.x;
      target.y = next.y;
      setActiveAttr(true);
      schedule();
    }

    function handlePointerLeave() {
      if (!active && target.x === 0 && target.y === 0) {
        return;
      }
      active = false;
      target.x = 0;
      target.y = 0;
      schedule();
    }

    function handlePreferenceChange() {
      if (!canUse()) {
        reset();
      }
    }

    element.addEventListener('pointermove', handlePointerMove);
    element.addEventListener('pointerleave', handlePointerLeave);
    element.addEventListener('pointercancel', handlePointerLeave);
    window.addEventListener('scroll', markRectDirty, true);
    window.addEventListener('resize', markRectDirty);
    fineQuery.addEventListener('change', handlePreferenceChange);
    motionQuery.addEventListener('change', handlePreferenceChange);

    return () => {
      stopLoop();
      element.removeEventListener('pointermove', handlePointerMove);
      element.removeEventListener('pointerleave', handlePointerLeave);
      element.removeEventListener('pointercancel', handlePointerLeave);
      window.removeEventListener('scroll', markRectDirty, true);
      window.removeEventListener('resize', markRectDirty);
      fineQuery.removeEventListener('change', handlePreferenceChange);
      motionQuery.removeEventListener('change', handlePreferenceChange);
    };
  }, [max, iconMax]);

  return ref;
}

export default useMagnetic;
