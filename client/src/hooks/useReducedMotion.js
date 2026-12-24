import { useEffect, useState } from 'react';
import { REDUCED_MOTION_QUERY, prefersReducedMotion } from '@/lib/motion';

/**
 * Live reduced-motion preference. Components use it to skip entrance
 * animations and render final values immediately.
 */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(prefersReducedMotion);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    function handleChange(event) {
      setReduced(event.matches);
    }
    query.addEventListener('change', handleChange);
    return () => query.removeEventListener('change', handleChange);
  }, []);

  return reduced;
}
