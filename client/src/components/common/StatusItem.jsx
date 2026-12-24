import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const TONE_STYLES = {
  success: {
    icon: 'bg-[var(--success-surface)] text-[var(--success)]',
    value: 'text-foreground',
    dot: 'var(--success)',
  },
  danger: {
    icon: 'bg-[var(--danger-surface)] text-[var(--danger)]',
    value: 'text-foreground',
    dot: 'var(--danger)',
  },
  warning: {
    icon: 'bg-[var(--warning-surface)] text-[var(--warning)]',
    value: 'text-foreground',
    dot: 'var(--warning)',
  },
  neutral: {
    icon: 'bg-muted text-muted-foreground',
    value: 'text-foreground',
    dot: 'var(--muted-foreground)',
  },
};

/**
 * Compact status tile: label, icon and current value.
 */
export default function StatusItem({
  icon: Icon,
  label,
  value,
  description,
  tone = 'neutral',
  live = false,
}) {
  const styles = TONE_STYLES[tone] || TONE_STYLES.neutral;

  return (
    <Card className="hover-lift surface-raised gap-3 border-border py-4 shadow-none">
      <CardContent className="px-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            {label}
          </p>
          <span
            className={cn('flex size-8 items-center justify-center rounded-lg', styles.icon)}
            aria-hidden="true"
          >
            <Icon className="size-4" />
          </span>
        </div>

        <p className={cn('mt-2 flex items-center gap-2 text-base font-semibold', styles.value)}>
          {tone !== 'neutral' ? (
            <span
              className="status-dot"
              data-live={live ? 'true' : 'false'}
              style={{ '--dot-color': styles.dot }}
              aria-hidden="true"
            />
          ) : null}
          <span className="tabular-nums">{value}</span>
        </p>

        {description ? <p className="mt-1 text-xs text-muted-foreground">{description}</p> : null}
      </CardContent>
    </Card>
  );
}
