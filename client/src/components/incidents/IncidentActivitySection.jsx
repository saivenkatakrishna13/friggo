import { useMemo, useState } from 'react';
import { Clock, Filter, History, Loader2 } from 'lucide-react';
import ActivityTimeline from '@/components/incidents/ActivityTimeline';
import CommentComposer from '@/components/incidents/CommentComposer';
import ErrorState from '@/components/common/ErrorState';
import Skeleton from '@/components/common/Skeleton';
import { Button } from '@/components/ui/button';
import { useEngineers } from '@/hooks/useEngineers';
import { ACTIVITY_PAGE_LIMIT } from '@/utils/constants';
import { cn } from '@/lib/utils';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'comments', label: 'Comments' },
  { id: 'system', label: 'System changes' },
];

function matchesFilter(activity, filter) {
  if (filter === 'comments') {
    return activity.action === 'comment_added';
  }
  if (filter === 'system') {
    return activity.action !== 'comment_added';
  }
  return true;
}

export default function IncidentActivitySection({
  incidentId,
  incident,
  timelineQuery,
  activities,
  pagination,
  onLoadMore,
  loadingMore,
}) {
  const [filter, setFilter] = useState('all');
  const engineersQuery = useEngineers();

  const resolveUser = useMemo(() => {
    const map = new Map();
    for (const person of [incident?.reportedBy, incident?.assignedTo, incident?.resolvedBy]) {
      if (person?.id && person?.name) {
        map.set(String(person.id), person.name);
      }
    }
    for (const engineer of engineersQuery.data ?? []) {
      if (engineer?.id && engineer?.name) {
        map.set(String(engineer.id), engineer.name);
      }
    }
    for (const activity of activities) {
      if (activity?.actor?.id && activity?.actor?.name) {
        map.set(String(activity.actor.id), activity.actor.name);
      }
    }
    return (id) => {
      if (id === null || id === undefined) {
        return null;
      }
      const key = typeof id === 'object' ? String(id.id ?? id._id ?? '') : String(id);
      return map.get(key) ?? null;
    };
  }, [incident, engineersQuery.data, activities]);

  const visible = useMemo(
    () => activities.filter((activity) => matchesFilter(activity, filter)),
    [activities, filter]
  );

  const hasMore = Boolean(timelineQuery.hasNextPage);

  return (
    <section className="min-w-0 space-y-4" aria-labelledby="timeline-heading" id="activity">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="size-4 text-primary" aria-hidden="true" />
            <h2 id="timeline-heading" className="text-sm font-semibold">
              Activity timeline
            </h2>
          </div>
          {pagination ? (
            <span className="text-xs text-muted-foreground">
              {pagination.totalItems} event{pagination.totalItems === 1 ? '' : 's'}
            </span>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Filter className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <div
            role="group"
            aria-label="Filter activity"
            className="flex flex-wrap gap-1 rounded-lg border border-border bg-background/60 p-1"
          >
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                aria-pressed={filter === item.id}
                className={cn(
                  'press-feedback cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none',
                  filter === item.id
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          Filters apply to the loaded activity. Use Load more to include older events.
        </p>

        <div className="mt-5">
          <CommentComposer incidentId={incidentId} />
        </div>

        {timelineQuery.isPending ? (
          <div className="mt-5 space-y-5" aria-hidden="true">
            {Array.from({ length: 3 }, (_item, index) => (
              <div key={index} className="flex gap-3">
                <Skeleton className="size-7 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-32" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {timelineQuery.isError ? (
          <ErrorState
            error={timelineQuery.error}
            title="Activity timeline could not be loaded"
            message="The incident details are available, but its timeline is unavailable right now."
            onRetry={() => timelineQuery.refetch()}
            retryLabel="Retry"
            compact
            className="mt-4"
          />
        ) : null}

        {!timelineQuery.isPending && !timelineQuery.isError ? (
          <>
            {activities.length === 0 ? (
              <div className="mt-4 flex items-center gap-3 rounded-lg border border-dashed border-border px-4 py-5">
                <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
              </div>
            ) : visible.length === 0 ? (
              <div className="mt-4 flex items-center gap-3 rounded-lg border border-dashed border-border px-4 py-5">
                <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">
                  No loaded activity matches this filter.{' '}
                  {hasMore ? 'Load more to include older events.' : ''}
                </p>
              </div>
            ) : (
              <div className="mt-5">
                <ActivityTimeline activities={visible} resolveUser={resolveUser} />
              </div>
            )}

            {hasMore ? (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <p className="text-xs text-muted-foreground">
                  Showing {activities.length} of {pagination?.totalItems ?? activities.length}{' '}
                  loaded events.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onLoadMore}
                  disabled={loadingMore || timelineQuery.isFetchingNextPage}
                  aria-busy={loadingMore || timelineQuery.isFetchingNextPage}
                >
                  {loadingMore || timelineQuery.isFetchingNextPage ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : null}
                  {loadingMore || timelineQuery.isFetchingNextPage
                    ? 'Loading more…'
                    : 'Load more activity'}
                </Button>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
