import { Box, Database, Layers, Network, Server, ShieldCheck } from 'lucide-react';
import { CATEGORY_LABELS } from '@/utils/constants';
import { cn } from '@/lib/utils';

const CATEGORY_ICONS = {
  infrastructure: Server,
  application: Layers,
  database: Database,
  network: Network,
  security: ShieldCheck,
  other: Box,
};

export default function CategoryBadge({ category, className }) {
  const Icon = CATEGORY_ICONS[category] ?? Box;
  const label = CATEGORY_LABELS[category] ?? category ?? 'Unknown';

  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1.5 rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-medium text-secondary-foreground whitespace-nowrap',
        className
      )}
    >
      <Icon className="size-3 text-muted-foreground" aria-hidden="true" />
      {label}
    </span>
  );
}
