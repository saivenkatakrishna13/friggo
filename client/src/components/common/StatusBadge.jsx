import { CheckCircle2, CircleDot, Eye, Search } from 'lucide-react';
import { STATUS_LABELS } from '@/utils/constants';
import { cn } from '@/lib/utils';

const STATUS_META = {
  reported: {
    Icon: CircleDot,
    color: 'var(--status-reported)',
    background: 'var(--status-reported-bg)',
    borderColor: 'var(--status-reported-border)',
  },
  investigating: {
    Icon: Search,
    color: 'var(--status-investigating)',
    background: 'var(--status-investigating-bg)',
    borderColor: 'var(--status-investigating-border)',
  },
  monitoring: {
    Icon: Eye,
    color: 'var(--status-monitoring)',
    background: 'var(--status-monitoring-bg)',
    borderColor: 'var(--status-monitoring-border)',
  },
  resolved: {
    Icon: CheckCircle2,
    color: 'var(--status-resolved)',
    background: 'var(--status-resolved-bg)',
    borderColor: 'var(--status-resolved-border)',
  },
};

export default function StatusBadge({ status, className }) {
  const meta = STATUS_META[status] ?? {
    Icon: CircleDot,
    color: 'var(--muted-foreground)',
    background: 'var(--muted)',
    borderColor: 'var(--border)',
  };
  const { Icon } = meta;
  const label = STATUS_LABELS[status] ?? status ?? 'Unknown';

  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        className
      )}
      style={{ color: meta.color, backgroundColor: meta.background, borderColor: meta.borderColor }}
    >
      <Icon className="size-3" aria-hidden="true" />
      {label}
    </span>
  );
}
