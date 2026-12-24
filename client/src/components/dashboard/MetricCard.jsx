import { Link } from 'react-router-dom';
import AnimatedNumber from '@/components/common/AnimatedNumber';
import { useCardSpotlight } from '@/hooks/useCardSpotlight';
import { cn } from '@/lib/utils';

const ICON_TONES = {
  primary: 'bg-accent text-primary ring-primary/20',
  info: 'bg-[var(--info-surface)] text-[var(--info)] ring-[var(--info-border)]',
  success: 'bg-[var(--success-surface)] text-[var(--success)] ring-[var(--success-border)]',
  warning: 'bg-[var(--warning-surface)] text-[var(--warning)] ring-[var(--warning-border)]',
  danger: 'bg-[var(--danger-surface)] text-[var(--danger)] ring-[var(--danger-border)]',
  muted: 'bg-muted text-muted-foreground ring-border',
};

const ACCENTS = {
  primary: 'var(--primary)',
  info: 'var(--info)',
  success: 'var(--success)',
  warning: 'var(--warning)',
  danger: 'var(--danger)',
  muted: 'var(--muted-foreground)',
};

export default function MetricCard({ label, value, helper, Icon, to, tone = 'primary' }) {
  const cardRef = useCardSpotlight({ tilt: false });
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p
          className={cn(
            'text-xs font-medium text-muted-foreground transition-colors',
            to &&
              'underline decoration-transparent underline-offset-4 group-hover:text-foreground group-hover:decoration-primary/60'
          )}
        >
          {label}
        </p>
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset',
            ICON_TONES[tone] ?? ICON_TONES.primary
          )}
        >
          <Icon className="size-3.5" aria-hidden="true" />
        </span>
      </div>
      <AnimatedNumber
        value={value}
        className="mt-2.5 block text-[1.65rem] leading-none font-semibold tracking-tight"
      />
      {helper ? (
        <p className="mt-2 text-[11px] leading-snug text-muted-foreground">{helper}</p>
      ) : null}
    </>
  );

  const style = { '--metric-accent': ACCENTS[tone] ?? ACCENTS.primary };
  const baseClass =
    'spotlight-card spotlight-card--flat metric-card group block rounded-xl border border-border bg-card p-4';

  if (to) {
    return (
      <Link
        ref={cardRef}
        to={to}
        style={style}
        className={cn(
          baseClass,
          'hover:border-primary/45 hover:bg-accent/25 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
        )}
      >
        {content}
      </Link>
    );
  }

  return (
    <div ref={cardRef} style={style} className={baseClass}>
      {content}
    </div>
  );
}
