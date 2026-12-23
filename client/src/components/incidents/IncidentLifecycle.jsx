import { Check, Circle } from 'lucide-react';
import { getLifecycleStages } from '@/utils/incidentWorkflow';
import { cn } from '@/lib/utils';

/**
 * Lifecycle progress from the backend status only. No timestamps are shown
 * or invented.
 */
export default function IncidentLifecycle({ status }) {
  const stages = getLifecycleStages(status);
  const current = stages.find((stage) => stage.state === 'current');

  return (
    <section
      aria-labelledby="lifecycle-heading"
      className="rounded-xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="lifecycle-heading" className="text-sm font-semibold">
          Lifecycle
        </h2>
        {current ? (
          <span className="text-xs text-muted-foreground">
            Current stage: <span className="font-medium text-foreground">{current.label}</span>
          </span>
        ) : null}
      </div>

      <ol className="mt-4 grid gap-0 sm:grid-cols-4 sm:gap-2">
        {stages.map((stage, index) => {
          const complete = stage.state === 'complete';
          const isCurrent = stage.state === 'current';
          const pending = stage.state === 'pending';
          const hasNext = index < stages.length - 1;
          const lineActive = complete || isCurrent;

          return (
            <li
              key={stage.status}
              aria-current={isCurrent ? 'step' : undefined}
              className="relative flex items-start gap-3 pb-3 last:pb-0 sm:pb-0 sm:flex-col sm:items-center sm:gap-1.5 sm:text-center"
            >
              {hasNext ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute top-6 left-[11px] w-0.5 h-[calc(100%-1.5rem)] sm:top-3 sm:left-[calc(50%+0.9rem)] sm:h-0.5 sm:w-[calc(100%-1.8rem)]',
                    lineActive ? 'bg-primary/40' : 'bg-border'
                  )}
                />
              ) : null}

              <span
                className={cn(
                  'relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors',
                  complete && 'border-primary/50 bg-primary/15 text-primary',
                  isCurrent && 'border-primary bg-primary text-primary-foreground',
                  pending && 'border-border bg-background text-muted-foreground'
                )}
              >
                {complete ? (
                  <Check className="size-3.5" aria-hidden="true" />
                ) : isCurrent ? (
                  <span className="size-2 rounded-full bg-primary-foreground" aria-hidden="true" />
                ) : (
                  <Circle className="size-2.5" aria-hidden="true" />
                )}
              </span>

              <div className="min-w-0 sm:mt-1">
                <p
                  className={cn(
                    'text-xs font-medium',
                    isCurrent ? 'text-foreground' : 'text-muted-foreground'
                  )}
                >
                  {stage.label}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {complete ? 'Completed' : isCurrent ? 'Current' : 'Pending'}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
