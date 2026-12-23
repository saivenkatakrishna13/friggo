import { Link } from 'react-router-dom';
import { formatCount } from '@/utils/format';
import { cn } from '@/lib/utils';

const ICON_TONES = {
  primary: 'bg-accent text-primary',
  info: 'bg-[var(--info-surface)] text-[var(--info)]',
  success: 'bg-[var(--success-surface)] text-[var(--success)]',
  warning: 'bg-[var(--warning-surface)] text-[var(--warning)]',
  danger: 'bg-[var(--danger-surface)] text-[var(--danger)]',
  muted: 'bg-muted text-muted-foreground',
};

export default function MetricCard({ label, value, helper, Icon, to, tone = 'primary' }) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p
          className={cn(
            'text-xs font-medium text-muted-foreground',
            to &&
              'underline decoration-transparent underline-offset-4 transition-colors group-hover:text-foreground group-hover:decoration-primary/60'
          )}
        >
          {label}
        </p>
        <span
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-lg',
            ICON_TONES[tone] ?? ICON_TONES.primary
          )}
        >
          <Icon className="size-3.5" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
        {formatCount(value)}
      </p>
      {helper ? (
        <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{helper}</p>
      ) : null}
    </>
  );

  if (to) {
    return (
      <Link
        to={to}
        className="group relative block rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/45 hover:bg-accent/35 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {content}
      </Link>
    );
  }

  return <div className="rounded-xl border border-border bg-card p-4">{content}</div>;
}
