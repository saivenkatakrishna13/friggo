import { useMagnetic } from '@/hooks/useMagnetic';
import { cn } from '@/lib/utils';

/**
 * Magnetic wrapper for public calls to action. The wrapper moves a few
 * pixels toward the pointer and returns smoothly on leave. Keep form submit
 * buttons and operational controls out of this component.
 */
export default function Magnetic({
  children,
  className,
  reflection = false,
  max = 4,
  iconMax = 6,
}) {
  const ref = useMagnetic({ max, iconMax });

  return (
    <span ref={ref} className={cn('magnetic', reflection && 'magnetic--reflection', className)}>
      {children}
    </span>
  );
}
