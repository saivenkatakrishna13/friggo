import { useEffect } from 'react';
import { approach, clamp, isSettled } from '@/utils/pointerMath';

const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Slight pointer parallax for an illustration. Listeners sit on the larger
 * source panel; CSS custom properties are written on the target element.
 * Settles and stops when the pointer is idle or leaves the panel.
 */
export function usePointerParallax(sourceRef, targetRef, { max = 4, maxTilt = 1.1 } = {}) {
  useEffect(() => {
    const source = sourceRef.current;
    const targetElement = targetRef.current;
    if (!source || !targetElement || typeof window === 'undefined') {
      return undefined;
    }

    const fineQuery = window.matchMedia(FINE_POINTER_QUERY);
    const motionQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    let frameId = null;
    let lastTime = null;
    let rect = null;
    let rectDirty = true;
    let active = false;
    const target = { x: 0, y: 0, rx: 0, ry: 0 };
    const current = { x: 0, y: 0, rx: 0, ry: 0 };

    function canUse() {
      return fineQuery.matches && !motionQuery.matches;
    }

    function writeVars() {
      targetElement.style.setProperty('--parallax-x', `${current.x.toFixed(2)}px`);
      targetElement.style.setProperty('--parallax-y', `${current.y.toFixed(2)}px`);
      targetElement.style.setProperty('--parallax-rx', `${current.rx.toFixed(2)}deg`);
      targetElement.style.setProperty('--parallax-ry', `${current.ry.toFixed(2)}deg`);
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
      target.rx = 0;
      target.ry = 0;
      current.x = 0;
      current.y = 0;
      current.rx = 0;
      current.ry = 0;
      ['--parallax-x', '--parallax-y', '--parallax-rx', '--parallax-ry'].forEach((name) =>
        targetElement.style.removeProperty(name)
      );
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
      const rate = active ? 9 : 7;
      current.x = approach(current.x, target.x, delta, rate);
      current.y = approach(current.y, target.y, delta, rate);
      current.rx = approach(current.rx, target.rx, delta, rate);
      current.ry = approach(current.ry, target.ry, delta, rate);
      writeVars();

      const done =
        isSettled(current.x, target.x, 0.05) &&
        isSettled(current.y, target.y, 0.05) &&
        isSettled(current.rx, target.rx, 0.03) &&
        isSettled(current.ry, target.ry, 0.03);
      if (done) {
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
        rect = source.getBoundingClientRect();
        rectDirty = false;
      }
      if (!rect.width || !rect.height) {
        return;
      }
      const nx = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      const ny = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      active = true;
      target.x = nx * max;
      target.y = ny * max;
      target.rx = -ny * maxTilt;
      target.ry = nx * maxTilt;
      schedule();
    }

    function handlePointerLeave() {
      if (!active && target.x === 0 && target.y === 0) {
        return;
      }
      active = false;
      target.x = 0;
      target.y = 0;
      target.rx = 0;
      target.ry = 0;
      schedule();
    }

    function handlePreferenceChange() {
      if (!canUse()) {
        reset();
      }
    }

    source.addEventListener('pointermove', handlePointerMove);
    source.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('scroll', markRectDirty, true);
    window.addEventListener('resize', markRectDirty);
    fineQuery.addEventListener('change', handlePreferenceChange);
    motionQuery.addEventListener('change', handlePreferenceChange);

    return () => {
      stopLoop();
      source.removeEventListener('pointermove', handlePointerMove);
      source.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('scroll', markRectDirty, true);
      window.removeEventListener('resize', markRectDirty);
      fineQuery.removeEventListener('change', handlePreferenceChange);
      motionQuery.removeEventListener('change', handlePreferenceChange);
    };
  }, [sourceRef, targetRef, max, maxTilt]);
}

export default usePointerParallax;
