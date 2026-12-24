import { Check, CircleDot, Eye, Search } from 'lucide-react';
import { getLifecycleStages } from '@/utils/incidentWorkflow';
import { cn } from '@/lib/utils';

const STAGE_ICONS = {
  reported: CircleDot,
  investigating: Search,
  monitoring: Eye,
  resolved: Check,
};

/**
 * Lifecycle progress from the backend status only. No timestamps are shown
 * or invented.
 */
export default function IncidentLifecycle({ status }) {
  const stages = getLifecycleStages(status);
  const current = stages.find((stage) => stage.state === 'current');
  const currentIndex = stages.findIndex((stage) => stage.state === 'current');

  return (
    <section
      aria-labelledby="lifecycle-heading"
      className="surface-raised rounded-xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 id="lifecycle-heading" className="text-sm font-semibold">
            Lifecycle
          </h2>
          <span className="rounded-md border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {currentIndex >= 0 ? `${currentIndex + 1} / ${stages.length}` : `0 / ${stages.length}`}
          </span>
        </div>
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
          const Icon = STAGE_ICONS[stage.status] ?? CircleDot;

          return (
            <li
              key={stage.status}
              aria-current={isCurrent ? 'step' : undefined}
              className="relative flex items-start gap-3 pb-3 last:pb-0 sm:flex-col sm:items-center sm:gap-1.5 sm:pb-0 sm:text-center"
            >
              {hasNext ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute top-6 left-[11px] h-[calc(100%-1.5rem)] w-0.5 overflow-hidden rounded-full sm:top-3 sm:left-[calc(50%+0.9rem)] sm:h-0.5 sm:w-[calc(100%-1.8rem)]',
                    lineActive ? 'bg-primary/25' : 'bg-border'
                  )}
                >
                  <span
                    className={cn(
                      'block h-full w-full rounded-full bg-primary transition-colors duration-300',
                      lineActive ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                </span>
              ) : null}

              <span
                className={cn(
                  'relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border transition-[background-color,border-color,color,box-shadow] duration-300',
                  complete && 'border-primary/50 bg-primary/15 text-primary',
                  isCurrent &&
                    'border-primary bg-primary text-primary-foreground shadow-[0_0_0_4px_color-mix(in_srgb,var(--primary)_18%,transparent)]',
                  pending && 'border-border bg-background text-muted-foreground'
                )}
              >
                <Icon className="size-3" aria-hidden="true" />
              </span>

              <div className="min-w-0 sm:mt-1">
                <p
                  className={cn(
                    'text-xs font-medium transition-colors duration-300',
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
