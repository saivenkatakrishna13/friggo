import { useEffect, useRef } from 'react';
import { approach, computeTiltTarget, isSettled } from '@/utils/pointerMath';

const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Pointer spotlight for cards. Writes CSS custom properties directly on the
 * card element in a requestAnimationFrame loop, so React never rerenders on
 * pointer movement. Tilt and depth are optional; the loop stops when the
 * pointer is idle and interpolation has settled.
 */
export function useCardSpotlight({ tilt = true } = {}) {
  const ref = useRef(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof window === 'undefined') {
      return undefined;
    }

    const fineQuery = window.matchMedia(FINE_POINTER_QUERY);
    const motionQuery = window.matchMedia(REDUCED_MOTION_QUERY);

    let frameId = null;
    let lastTime = null;
    let rect = null;
    let rectDirty = true;
    let active = false;
    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };
    const tiltTarget = { rotateX: 0, rotateY: 0, depthX: 0, depthY: 0 };
    const tiltCurrent = { rotateX: 0, rotateY: 0, depthX: 0, depthY: 0 };
    let targetOpacity = 0;
    let currentOpacity = 0;
    let activeAttr = null;

    function canUse() {
      return fineQuery.matches && !motionQuery.matches;
    }

    function writeVars() {
      element.style.setProperty('--spot-x', `${current.x.toFixed(1)}px`);
      element.style.setProperty('--spot-y', `${current.y.toFixed(1)}px`);
      element.style.setProperty('--spot-o', currentOpacity.toFixed(3));
      if (tilt) {
        element.style.setProperty('--tilt-x', `${tiltCurrent.rotateX.toFixed(2)}deg`);
        element.style.setProperty('--tilt-y', `${tiltCurrent.rotateY.toFixed(2)}deg`);
        element.style.setProperty('--depth-x', `${tiltCurrent.depthX.toFixed(2)}px`);
        element.style.setProperty('--depth-y', `${tiltCurrent.depthY.toFixed(2)}px`);
      }
    }

    function setActiveAttr(value) {
      if (activeAttr === value) {
        return;
      }
      activeAttr = value;
      if (value) {
        element.setAttribute('data-spotlight-active', 'true');
      } else {
        element.removeAttribute('data-spotlight-active');
      }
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
      targetOpacity = 0;
      currentOpacity = 0;
      current.x = 0;
      current.y = 0;
      target.x = 0;
      target.y = 0;
      tiltTarget.rotateX = 0;
      tiltTarget.rotateY = 0;
      tiltTarget.depthX = 0;
      tiltTarget.depthY = 0;
      tiltCurrent.rotateX = 0;
      tiltCurrent.rotateY = 0;
      tiltCurrent.depthX = 0;
      tiltCurrent.depthY = 0;
      [
        '--spot-x',
        '--spot-y',
        '--spot-o',
        '--tilt-x',
        '--tilt-y',
        '--depth-x',
        '--depth-y',
      ].forEach((name) => element.style.removeProperty(name));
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

      current.x = approach(current.x, target.x, delta, 14);
      current.y = approach(current.y, target.y, delta, 14);
      currentOpacity = approach(
        currentOpacity,
        targetOpacity,
        delta,
        targetOpacity > currentOpacity ? 10 : 7
      );
      if (tilt) {
        tiltCurrent.rotateX = approach(tiltCurrent.rotateX, tiltTarget.rotateX, delta, 10);
        tiltCurrent.rotateY = approach(tiltCurrent.rotateY, tiltTarget.rotateY, delta, 10);
        tiltCurrent.depthX = approach(tiltCurrent.depthX, tiltTarget.depthX, delta, 10);
        tiltCurrent.depthY = approach(tiltCurrent.depthY, tiltTarget.depthY, delta, 10);
      }
      writeVars();

      const tiltDone =
        !tilt ||
        (isSettled(tiltCurrent.rotateX, tiltTarget.rotateX, 0.03) &&
          isSettled(tiltCurrent.rotateY, tiltTarget.rotateY, 0.03) &&
          isSettled(tiltCurrent.depthX, tiltTarget.depthX, 0.05) &&
          isSettled(tiltCurrent.depthY, tiltTarget.depthY, 0.05));
      const spotDone =
        isSettled(current.x, target.x, 0.4) &&
        isSettled(current.y, target.y, 0.4) &&
        isSettled(currentOpacity, targetOpacity, 0.008);

      if (spotDone && tiltDone) {
        if (!active && currentOpacity <= 0.01) {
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
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (!active && currentOpacity < 0.05) {
        current.x = x;
        current.y = y;
      }
      active = true;
      target.x = x;
      target.y = y;
      targetOpacity = 1;
      if (tilt) {
        const next = computeTiltTarget({
          pointerX: event.clientX,
          pointerY: event.clientY,
          rect,
          maxTilt: 3.6,
          maxDepth: 5,
        });
        tiltTarget.rotateX = next.rotateX;
        tiltTarget.rotateY = next.rotateY;
        tiltTarget.depthX = next.depthX;
        tiltTarget.depthY = next.depthY;
      }
      setActiveAttr(true);
      schedule();
    }

    function handlePointerLeave() {
      if (!active && targetOpacity === 0) {
        return;
      }
      active = false;
      targetOpacity = 0;
      tiltTarget.rotateX = 0;
      tiltTarget.rotateY = 0;
      tiltTarget.depthX = 0;
      tiltTarget.depthY = 0;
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
  }, [tilt]);

  return ref;
}

export default useCardSpotlight;
