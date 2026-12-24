import { cn } from '@/lib/utils';

const ILLUSTRATIONS = {
  inbox: (
    <>
      <rect
        x="18"
        y="30"
        width="76"
        height="50"
        rx="10"
        fill="var(--surface-2)"
        stroke="var(--border)"
        strokeWidth="2"
      />
      <path
        d="M18 54h20l6 10h24l6-10h20"
        fill="none"
        stroke="var(--primary)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.8"
      />
      <circle cx="86" cy="24" r="5" fill="var(--cyan)" opacity="0.85" />
      <path d="M86 29v6" stroke="var(--cyan)" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
    </>
  ),
  search: (
    <>
      <circle
        cx="50"
        cy="46"
        r="20"
        fill="var(--surface-2)"
        stroke="var(--primary)"
        strokeWidth="2"
        opacity="0.85"
      />
      <path
        d="m65 61 14 14"
        stroke="var(--primary)"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.8"
      />
      <path
        d="M42 46h16M42 52h10"
        stroke="var(--muted-foreground)"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.7"
      />
      <circle cx="86" cy="28" r="3.5" fill="var(--cyan)" opacity="0.8" />
    </>
  ),
  activity: (
    <>
      <path d="M22 32v48" stroke="var(--border)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="22" cy="40" r="5" fill="var(--primary)" opacity="0.85" />
      <circle cx="22" cy="58" r="5" fill="var(--cyan)" opacity="0.8" />
      <circle cx="22" cy="76" r="5" fill="var(--border)" />
      <rect x="36" y="34" width="46" height="8" rx="4" fill="var(--muted)" />
      <rect x="36" y="53" width="36" height="8" rx="4" fill="var(--muted)" />
      <rect x="36" y="71" width="42" height="8" rx="4" fill="var(--muted)" />
    </>
  ),
};

/**
 * Original lightweight empty-state illustration with an optional next action.
 */
export default function EmptyState({
  illustration = 'inbox',
  title,
  description,
  action,
  className,
  compact = false,
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface/40 px-4 text-center',
        compact ? 'py-6' : 'py-10',
        className
      )}
    >
      <svg
        viewBox="0 0 112 100"
        className={cn('h-auto', compact ? 'w-16' : 'w-24')}
        aria-hidden="true"
        focusable="false"
      >
        {ILLUSTRATIONS[illustration] ?? ILLUSTRATIONS.inbox}
      </svg>
      <h3 className="mt-3 text-sm font-semibold text-foreground">{title}</h3>
      {description ? (
        <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
