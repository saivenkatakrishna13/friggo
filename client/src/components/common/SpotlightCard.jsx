import { useCardSpotlight } from '@/hooks/useCardSpotlight';
import { cn } from '@/lib/utils';

/**
 * Reusable pointer-responsive card. `tilt` adds a subtle 3D perspective
 * rotation and illustration depth for marketing cards. Without `tilt` the
 * card gets a soft pointer highlight only, which suits operational cards.
 */
export default function SpotlightCard({
  as: Component = 'div',
  tilt = false,
  className,
  children,
  ...rest
}) {
  const ref = useCardSpotlight({ tilt });

  return (
    <Component
      ref={ref}
      className={cn('spotlight-card', tilt && 'spotlight-card--tilt', className)}
      {...rest}
    >
      {children}
    </Component>
  );
}
