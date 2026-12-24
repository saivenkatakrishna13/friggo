import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cn } from '@/lib/utils';

/**
 * Scroll-triggered entrance wrapper. Content is visible by default and only
 * hides after JavaScript arms it while it is below the viewport. The first
 * intersection reveals it once with a short ease-out transition; subsequent
 * scrolls never repeat the entrance. Reduced motion shows the final state.
 */
export default function MotionReveal({
  as: Component = 'div',
  children,
  className,
  delay = 0,
  y = 18,
  style,
  ...rest
}) {
  const ref = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return undefined;
    }

    const revealNow = () => {
      element.removeAttribute('data-motion-armed');
      element.setAttribute('data-revealed', 'true');
    };

    if (reduced || typeof IntersectionObserver === 'undefined') {
      revealNow();
      return undefined;
    }

    const rect = element.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92 && rect.bottom > 0) {
      revealNow();
      return undefined;
    }

    element.setAttribute('data-motion-armed', 'true');
    element.setAttribute('data-revealed', 'false');

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          element.setAttribute('data-revealed', 'true');
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -6% 0px' }
    );
    observer.observe(element);

    function revealOnFocus() {
      observer.disconnect();
      revealNow();
    }
    element.addEventListener('focusin', revealOnFocus);
    return () => {
      observer.disconnect();
      element.removeEventListener('focusin', revealOnFocus);
    };
  }, [reduced]);

  return (
    <Component
      ref={ref}
      data-revealed="true"
      className={cn('motion-reveal', className)}
      style={{
        '--reveal-delay': `${delay}ms`,
        '--reveal-y': `${y}px`,
        ...style,
      }}
      {...rest}
    >
      {children}
    </Component>
  );
}
