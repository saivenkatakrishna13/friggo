import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const TONE_STYLES = {
  success: {
    icon: 'bg-emerald-50 text-emerald-600',
    value: 'text-emerald-700',
  },
  danger: {
    icon: 'bg-red-50 text-red-600',
    value: 'text-red-700',
  },
  warning: {
    icon: 'bg-amber-50 text-amber-600',
    value: 'text-amber-700',
  },
  neutral: {
    icon: 'bg-slate-100 text-slate-500',
    value: 'text-slate-700',
  },
};

/**
 * Compact status tile: label, icon and current value.
 */
export default function StatusItem({ icon: Icon, label, value, description, tone = 'neutral' }) {
  const styles = TONE_STYLES[tone] || TONE_STYLES.neutral;

  return (
    <Card className="gap-3 py-4 shadow-xs">
      <CardContent className="px-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {label}
          </p>
          <span
            className={cn('flex size-8 items-center justify-center rounded-md', styles.icon)}
            aria-hidden="true"
          >
            <Icon className="size-4" />
          </span>
        </div>

        <p className={cn('mt-2 text-base font-semibold', styles.value)}>{value}</p>

        {description ? <p className="mt-1 text-xs text-muted-foreground">{description}</p> : null}
      </CardContent>
    </Card>
  );
}
