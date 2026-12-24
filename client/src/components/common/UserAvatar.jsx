import { getInitials } from '@/utils/format';
import { cn } from '@/lib/utils';

export default function UserAvatar({ name, size = 'md', className, tone = 'default' }) {
  const initials = getInitials(name);
  const sizeClass =
    size === 'sm' ? 'size-6 text-[10px]' : size === 'lg' ? 'size-10 text-sm' : 'size-8 text-xs';

  return (
    <span
      aria-hidden="true"
      className={cn(
        'user-avatar inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none',
        tone === 'primary' ? 'bg-primary/15 text-primary' : 'bg-accent text-accent-foreground',
        sizeClass,
        className
      )}
    >
      {initials}
    </span>
  );
}
