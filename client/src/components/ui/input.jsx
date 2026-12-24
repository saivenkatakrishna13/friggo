import { cn } from '@/lib/utils';

export const fieldBaseClass =
  'flex w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground shadow-none transition-colors outline-none placeholder:text-muted-foreground/70 focus-visible:border-[var(--ring)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-[var(--danger)] aria-invalid:ring-2 aria-invalid:ring-[var(--danger)]/40';

export function Input({ className, type = 'text', ...props }) {
  return <input type={type} className={cn(fieldBaseClass, 'h-11 sm:h-9', className)} {...props} />;
}

export function Textarea({ className, ...props }) {
  return <textarea className={cn(fieldBaseClass, 'min-h-28 py-2', className)} {...props} />;
}

export function Select({ className, children, ...props }) {
  return (
    <select
      className={cn(fieldBaseClass, 'select-input h-11 cursor-pointer sm:h-9', className)}
      {...props}
    >
      {children}
    </select>
  );
}
