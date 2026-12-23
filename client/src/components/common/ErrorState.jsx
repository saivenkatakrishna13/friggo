import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getErrorMessage, getErrorTitle, isOfflineError } from '@/utils/errors';
import { cn } from '@/lib/utils';

export default function ErrorState({
  error,
  title,
  message,
  onRetry,
  retryLabel = 'Try again',
  className,
  compact = false,
}) {
  const offline = isOfflineError(error);
  const Icon = offline ? WifiOff : AlertTriangle;
  const resolvedTitle = title || getErrorTitle(error, 'Could not load this data');
  const resolvedMessage = message || getErrorMessage(error);

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-start gap-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-surface)] p-4 sm:flex-row sm:items-center sm:justify-between',
        compact && 'p-3',
        className
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-background/60 text-[var(--danger)]">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{resolvedTitle}</p>
          <p className="mt-0.5 text-sm break-words text-muted-foreground">{resolvedMessage}</p>
          {typeof error?.status === 'number' && error.status >= 400 ? (
            <p className="mt-1 text-xs text-muted-foreground">HTTP status: {error.status}</p>
          ) : null}
        </div>
      </div>
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry} className="shrink-0">
          <RefreshCw aria-hidden="true" />
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
