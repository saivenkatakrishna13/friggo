import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { MOTION, counterValue } from '@/lib/motion';
import { formatCount } from '@/utils/format';
import { cn } from '@/lib/utils';

/**
 * Animated counter for real API values. It counts from the previous value when
 * the value changes, renders the final value at once for reduced motion, and
 * never replays when a background refresh returns the same value.
 */
export default function AnimatedNumber({ value, duration = MOTION.counter, className }) {
  const numeric = Number.isFinite(Number(value)) ? Number(value) : 0;
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(() => (reduceMotion ? numeric : 0));
  const fromRef = useRef(reduceMotion ? numeric : 0);

  useEffect(() => {
    if (reduceMotion) {
      fromRef.current = numeric;
      return undefined;
    }

    const from = fromRef.current;
    if (from === numeric) {
      return undefined;
    }

    let frameId = null;
    const startedAt = performance.now();

    function step(now) {
      const progress = Math.min(1, (now - startedAt) / duration);
      const next = counterValue(from, numeric, progress);
      fromRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        frameId = window.requestAnimationFrame(step);
      } else {
        fromRef.current = numeric;
        setDisplay(numeric);
      }
    }

    frameId = window.requestAnimationFrame(step);
    return () => {
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [numeric, duration, reduceMotion]);

  const shown = reduceMotion ? numeric : display;

  return <span className={cn('tabular-nums', className)}>{formatCount(shown)}</span>;
}
