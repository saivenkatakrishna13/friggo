import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { approach, clamp, isSettled } from '@/utils/pointerMath';
import { cn } from '@/lib/utils';

const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';

/**
 * Cursor-responsive ambient light and reactive grid for large public panels.
 * The pointer position is smoothed in a requestAnimationFrame loop and written
 * as CSS custom properties on the layer. The loop stops when the pointer is
 * idle and the current values match the targets. Touch devices and reduced
 * motion keep the static background only.
 */
export default function AmbientSpotlight({ targetRef, variant = 'hero', className }) {
  const layerRef = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const target = targetRef?.current;
    const layer = layerRef.current;
    if (!target || !layer || reduced || typeof window === 'undefined') {
      return undefined;
    }

    const fineQuery = window.matchMedia(FINE_POINTER_QUERY);

    let frameId = null;
    let lastTime = null;
    let scrollFrame = null;
    let rect = null;
    let rectDirty = true;
    let hasPointer = false;
    let activeAttr = false;
    const targetPos = { x: 0, y: 0 };
    const currentPos = { x: 0, y: 0 };
    const lastClient = { x: 0, y: 0 };
    let targetOpacity = 0;
    let currentOpacity = 0;

    function writeVars() {
      layer.style.setProperty('--spot-x', `${currentPos.x.toFixed(1)}px`);
      layer.style.setProperty('--spot-y', `${currentPos.y.toFixed(1)}px`);
      layer.style.setProperty('--spot-o', currentOpacity.toFixed(3));
      const active = currentOpacity > 0.02;
      if (active !== activeAttr) {
        activeAttr = active;
        layer.setAttribute('data-spotlight-active', active ? 'true' : 'false');
      }
    }

    function stopLoop() {
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
        frameId = null;
      }
      lastTime = null;
    }

    function clearLayer() {
      layer.style.removeProperty('--spot-x');
      layer.style.removeProperty('--spot-y');
      layer.style.removeProperty('--spot-o');
      layer.style.removeProperty('--ambient-depth');
      layer.removeAttribute('data-spotlight-active');
    }

    function reset() {
      stopLoop();
      hasPointer = false;
      targetOpacity = 0;
      currentOpacity = 0;
      activeAttr = false;
      clearLayer();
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

      currentPos.x = approach(currentPos.x, targetPos.x, delta, 9);
      currentPos.y = approach(currentPos.y, targetPos.y, delta, 9);
      currentOpacity = approach(
        currentOpacity,
        targetOpacity,
        delta,
        targetOpacity > currentOpacity ? 10 : 6.5
      );
      writeVars();

      const done =
        isSettled(currentPos.x, targetPos.x, 0.4) &&
        isSettled(currentPos.y, targetPos.y, 0.4) &&
        isSettled(currentOpacity, targetOpacity, 0.008);
      if (done) {
        if (targetOpacity === 0) {
          hasPointer = false;
          reset();
        } else {
          lastTime = null;
        }
        return;
      }
      frameId = window.requestAnimationFrame(tick);
    }

    function updateRect() {
      rect = target.getBoundingClientRect();
      rectDirty = false;
    }

    function setTargetFromClient(clientX, clientY) {
      if (!rect || rectDirty) {
        updateRect();
      }
      if (!rect.width || !rect.height) {
        return;
      }
      const x = clamp(clientX - rect.left, 0, rect.width);
      const y = clamp(clientY - rect.top, 0, rect.height);
      if (!hasPointer || currentOpacity < 0.05) {
        currentPos.x = x;
        currentPos.y = y;
        hasPointer = true;
      }
      targetPos.x = x;
      targetPos.y = y;
      targetOpacity = 1;
      schedule();
    }

    function handlePointerMove(event) {
      if (event.pointerType && event.pointerType !== 'mouse') {
        return;
      }
      if (!fineQuery.matches) {
        return;
      }
      lastClient.x = event.clientX;
      lastClient.y = event.clientY;
      setTargetFromClient(event.clientX, event.clientY);
    }

    function handlePointerLeave() {
      if (!hasPointer && targetOpacity === 0) {
        return;
      }
      targetOpacity = 0;
      schedule();
    }

    function handlePointerCancel() {
      targetOpacity = 0;
      schedule();
    }

    function handlePreferenceChange() {
      if (!fineQuery.matches) {
        reset();
      }
    }

    function handleScroll() {
      rectDirty = true;
      if (scrollFrame !== null || !fineQuery.matches || (variant !== 'hero' && !hasPointer)) {
        return;
      }
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = null;
        if (!fineQuery.matches) return;
        if (variant === 'hero') {
          const shift = Math.min(22, Math.max(0, window.scrollY) * 0.08);
          layer.style.setProperty('--ambient-depth', `${shift.toFixed(1)}px`);
        }
        if (hasPointer && targetOpacity > 0) {
          updateRect();
          if (lastClient.y < rect.top || lastClient.y > rect.bottom) {
            handlePointerLeave();
          } else {
            setTargetFromClient(lastClient.x, lastClient.y);
          }
        }
      });
    }

    target.addEventListener('pointermove', handlePointerMove);
    target.addEventListener('pointerleave', handlePointerLeave);
    target.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', markDirty);
    fineQuery.addEventListener('change', handlePreferenceChange);

    function markDirty() {
      rectDirty = true;
    }

    if (variant === 'hero' && window.scrollY > 0) {
      const shift = Math.min(22, Math.max(0, window.scrollY) * 0.08);
      layer.style.setProperty('--ambient-depth', `${shift.toFixed(1)}px`);
    }

    return () => {
      stopLoop();
      if (scrollFrame !== null) {
        window.cancelAnimationFrame(scrollFrame);
        scrollFrame = null;
      }
      target.removeEventListener('pointermove', handlePointerMove);
      target.removeEventListener('pointerleave', handlePointerLeave);
      target.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', markDirty);
      fineQuery.removeEventListener('change', handlePreferenceChange);
      clearLayer();
    };
  }, [targetRef, variant, reduced]);

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      data-variant={variant}
      className={cn(
        'ambient-spotlight pointer-events-none absolute inset-0 overflow-hidden',
        className
      )}
    >
      <div className="ambient-grid-reactive" />
      {variant === 'hero' ? <div className="ambient-grid-dots" /> : null}
      <div className="ambient-spotlight-glow" />
    </div>
  );
}
