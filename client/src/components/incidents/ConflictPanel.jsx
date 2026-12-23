import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CONFLICT_TYPES } from '@/utils/incidentConflicts';

/**
 * Shown when a mutation fails with a conflict. For a stale version it
 * explains the cause and offers to load the latest server data.
 */
export default function ConflictPanel({
  conflict,
  onLoadLatest,
  loadingLatest = false,
  className,
}) {
  if (!conflict?.message) {
    return null;
  }

  const stale = conflict.type === CONFLICT_TYPES.STALE_VERSION;

  return (
    <div
      role="alert"
      className={
        'flex flex-col gap-3 rounded-lg border border-[var(--warning-border)] bg-[var(--warning-surface)] p-3 text-sm sm:flex-row sm:items-start sm:justify-between ' +
        (className ?? '')
      }
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <AlertTriangle
          className="mt-0.5 size-4 shrink-0 text-[var(--warning)]"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="font-semibold text-foreground">
            {stale ? 'Another user updated this incident' : 'The action could not be completed'}
          </p>
          <p className="mt-0.5 break-words text-muted-foreground">{conflict.message}</p>
          {stale ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Your input is kept. Load the latest version, review the differences, then confirm to
              submit again.
            </p>
          ) : null}
        </div>
      </div>
      {stale && onLoadLatest ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onLoadLatest}
          disabled={loadingLatest}
          className="shrink-0"
        >
          <RefreshCw className={loadingLatest ? 'animate-spin' : undefined} aria-hidden="true" />
          {loadingLatest ? 'Loading latest…' : 'Load latest'}
        </Button>
      ) : null}
    </div>
  );
}
