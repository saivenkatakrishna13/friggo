import { AlertTriangle, ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { PRIORITY_LABELS } from '@/utils/constants';
import { cn } from '@/lib/utils';

const PRIORITY_META = {
  P1: {
    Icon: AlertTriangle,
    color: 'var(--priority-p1)',
    background: 'var(--priority-p1-bg)',
    borderColor: 'var(--priority-p1-border)',
  },
  P2: {
    Icon: ArrowUp,
    color: 'var(--priority-p2)',
    background: 'var(--priority-p2-bg)',
    borderColor: 'var(--priority-p2-border)',
  },
  P3: {
    Icon: Minus,
    color: 'var(--priority-p3)',
    background: 'var(--priority-p3-bg)',
    borderColor: 'var(--priority-p3-border)',
  },
  P4: {
    Icon: ArrowDown,
    color: 'var(--priority-p4)',
    background: 'var(--priority-p4-bg)',
    borderColor: 'var(--priority-p4-border)',
  },
};

export default function PriorityBadge({ priority, showDescriptor = false, className }) {
  const meta = PRIORITY_META[priority] ?? PRIORITY_META.P4;
  const { Icon } = meta;
  const descriptor = PRIORITY_LABELS[priority];

  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap',
        className
      )}
      style={{ color: meta.color, backgroundColor: meta.background, borderColor: meta.borderColor }}
    >
      <Icon className="size-3" aria-hidden="true" />
      <span>{priority}</span>
      {showDescriptor && descriptor ? (
        <span className="font-normal opacity-85">{descriptor}</span>
      ) : null}
    </span>
  );
}
