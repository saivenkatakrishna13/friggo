import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  History,
  SearchX,
  UserRound,
  UserX,
} from 'lucide-react';
import ActivityTimeline from '@/components/incidents/ActivityTimeline';
import CategoryBadge from '@/components/common/CategoryBadge';
import ErrorState from '@/components/common/ErrorState';
import PaginationControls from '@/components/common/PaginationControls';
import PriorityBadge from '@/components/common/PriorityBadge';
import Skeleton from '@/components/common/Skeleton';
import StatusBadge from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { useIncident, useIncidentActivities } from '@/hooks/useIncidents';
import { usePageTitle } from '@/hooks/usePageTitle';
import { ACTIVITY_PAGE_LIMIT } from '@/utils/constants';
import { formatUtcDateTime } from '@/utils/format';
import { getSafeReturnPath, isValidObjectId } from '@/utils/validation';

function parseActivityPage(value) {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) {
    return 1;
  }
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

function getBackDetails(location, id) {
  const candidate = getSafeReturnPath(location.state?.from, '/incidents');
  const fallback =
    candidate === location.pathname || candidate === `/incidents/${id}` ? '/incidents' : candidate;

  if (fallback.startsWith('/dashboard')) {
    return { path: fallback, label: 'Back to dashboard' };
  }
  if (fallback.startsWith('/incidents')) {
    return { path: fallback, label: 'Back to incidents' };
  }
  return { path: fallback, label: 'Back' };
}

function MissingIncident({ back }) {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link
        to={back.path}
        className="inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {back.label}
      </Link>
      <div className="rounded-xl border border-border bg-card p-6 text-center">
        <span className="mx-auto flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <SearchX className="size-5" aria-hidden="true" />
        </span>
        <h1 className="mt-3 text-xl font-semibold tracking-tight">Incident not found</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          This incident does not exist or may have been removed. Check the incident link and try
          again.
        </p>
        <Button asChild size="sm" className="mt-4">
          <Link to={back.path}>{back.label}</Link>
        </Button>
      </div>
    </div>
  );
}

function DetailSkeleton({ back }) {
  return (
    <div className="space-y-4" aria-hidden="true">
      <Link
        to={back.path}
        className="inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {back.label}
      </Link>
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex gap-2">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-5 w-12" />
        </div>
        <Skeleton className="mt-4 h-7 w-3/4" />
        <Skeleton className="mt-3 h-4 w-48" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-4 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-5/6" />
            <Skeleton className="mt-2 h-4 w-2/3" />
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-36" />
            <div className="mt-4 space-y-4">
              {Array.from({ length: 3 }, (_item, index) => (
                <div key={index} className="flex gap-3">
                  <Skeleton className="size-7 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-28" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-4 h-4 w-full" />
            <Skeleton className="mt-3 h-4 w-full" />
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-4 h-4 w-full" />
            <Skeleton className="mt-3 h-4 w-4/5" />
          </div>
        </div>
      </div>
    </div>
  );
}

function PersonRow({ label, person, emptyLabel, missingNote }) {
  const name = person?.name || emptyLabel;

  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 flex items-start gap-2 text-sm font-medium break-words text-foreground">
        <UserRound className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span>
          {name}
          {!person && missingNote ? (
            <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
              {missingNote}
            </span>
          ) : null}
        </span>
      </dd>
    </div>
  );
}

export default function IncidentDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const validId = isValidObjectId(id);
  const back = getBackDetails(location, id);
  const activityPage = parseActivityPage(searchParams.get('activityPage'));

  const incidentQuery = useIncident(validId ? id : '');
  const activitiesQuery = useIncidentActivities(validId ? id : '', {
    page: activityPage,
    limit: ACTIVITY_PAGE_LIMIT,
  });
  const incident = incidentQuery.data;

  usePageTitle(incident ? `${incident.incidentNumber} · Incident` : 'Incident');

  function handleActivityPageChange(nextPage) {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) {
      next.delete('activityPage');
    } else {
      next.set('activityPage', String(nextPage));
    }
    setSearchParams(next);
  }

  if (!validId) {
    return <MissingIncident back={back} />;
  }

  if (incidentQuery.isPending) {
    return <DetailSkeleton back={back} />;
  }

  if (incidentQuery.isError) {
    if (incidentQuery.error?.status === 404) {
      return <MissingIncident back={back} />;
    }

    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link
          to={back.path}
          className="inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {back.label}
        </Link>
        <ErrorState
          error={incidentQuery.error}
          title="Incident could not be loaded"
          message="The incident details are unavailable right now. No placeholder record is shown."
          onRetry={() => incidentQuery.refetch()}
          retryLabel="Retry"
        />
      </div>
    );
  }

  if (!incident) {
    return <MissingIncident back={back} />;
  }

  const hasResolution = Boolean(
    incident.resolutionNotes || incident.resolvedAt || incident.resolvedBy
  );
  const activitiesData = activitiesQuery.data;
  const activities = activitiesData?.activities ?? [];
  const activitiesPagination = activitiesData?.pagination;
  const hasActivityPagination =
    activitiesPagination && (activitiesPagination.totalPages > 1 || activityPage > 1);

  return (
    <div className="space-y-4">
      <Link
        to={back.path}
        className="inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {back.label}
      </Link>

      <header className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mono-id text-muted-foreground">{incident.incidentNumber}</span>
          <StatusBadge status={incident.status} />
          <PriorityBadge priority={incident.priority} showDescriptor />
          <CategoryBadge category={incident.category} />
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight break-words">{incident.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Affected service:{' '}
          <span className="font-medium text-secondary-foreground">{incident.affectedService}</span>
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <section
            className="rounded-xl border border-border bg-card p-5"
            aria-labelledby="description-heading"
          >
            <div className="flex items-center gap-2">
              <FileText className="size-4 text-primary" aria-hidden="true" />
              <h2 id="description-heading" className="text-sm font-semibold">
                Description
              </h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed break-words whitespace-pre-wrap text-secondary-foreground">
              {incident.description}
            </p>
          </section>

          {hasResolution ? (
            <section
              className="rounded-xl border border-[var(--success-border)] bg-card p-5"
              aria-labelledby="resolution-heading"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-[var(--success)]" aria-hidden="true" />
                <h2 id="resolution-heading" className="text-sm font-semibold">
                  Resolution
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed break-words whitespace-pre-wrap text-secondary-foreground">
                {incident.resolutionNotes || 'No resolution notes were recorded.'}
              </p>
              <dl className="mt-4 grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Resolved by</dt>
                  <dd className="mt-1 font-medium break-words">
                    {incident.resolvedBy?.name || 'Unknown user'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Resolved at (UTC)</dt>
                  <dd className="mt-1 font-medium">{formatUtcDateTime(incident.resolvedAt)}</dd>
                </div>
              </dl>
            </section>
          ) : null}

          <section
            className="rounded-xl border border-border bg-card p-5"
            aria-labelledby="timeline-heading"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="size-4 text-primary" aria-hidden="true" />
                <h2 id="timeline-heading" className="text-sm font-semibold">
                  Activity timeline
                </h2>
              </div>
              {activitiesPagination ? (
                <span className="text-xs text-muted-foreground">
                  {activitiesPagination.totalItems} event
                  {activitiesPagination.totalItems === 1 ? '' : 's'}
                </span>
              ) : null}
            </div>

            {activitiesQuery.isPending ? (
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

            {activitiesQuery.isError ? (
              <ErrorState
                error={activitiesQuery.error}
                title="Activity timeline could not be loaded"
                message="The incident details are available, but its timeline is unavailable right now."
                onRetry={() => activitiesQuery.refetch()}
                retryLabel="Retry"
                compact
                className="mt-4"
              />
            ) : null}

            {!activitiesQuery.isPending && !activitiesQuery.isError ? (
              <>
                {activities.length === 0 ? (
                  <div className="mt-4 flex items-center gap-3 rounded-lg border border-dashed border-border px-4 py-5">
                    <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <p className="text-sm text-muted-foreground">
                      {activitiesPagination?.totalItems > 0
                        ? 'No activity events on this page.'
                        : 'No activity recorded yet.'}
                    </p>
                  </div>
                ) : (
                  <div className="mt-5">
                    <ActivityTimeline activities={activities} />
                  </div>
                )}

                {hasActivityPagination ? (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                    <PaginationControls
                      page={activitiesPagination.page}
                      totalPages={activitiesPagination.totalPages}
                      hasPreviousPage={activitiesPagination.hasPreviousPage}
                      hasNextPage={activitiesPagination.hasNextPage}
                      onPageChange={handleActivityPageChange}
                      disabled={activitiesQuery.isFetching}
                      label="Activity timeline pagination"
                    />
                    {activitiesPagination.totalItems > 0 && activities.length === 0 ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleActivityPageChange(1)}
                      >
                        Go to first page
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : null}
          </section>
        </div>

        <aside className="space-y-4">
          <section
            className="rounded-xl border border-border bg-card p-5"
            aria-labelledby="ownership-heading"
          >
            <div className="flex items-center gap-2">
              <UserRound className="size-4 text-primary" aria-hidden="true" />
              <h2 id="ownership-heading" className="text-sm font-semibold">
                Ownership
              </h2>
            </div>
            <dl className="mt-4 space-y-4">
              <PersonRow
                label="Reported by"
                person={incident.reportedBy}
                emptyLabel="Unknown user"
                missingNote="The reporter record is not available."
              />
              <div>
                <dt className="text-xs text-muted-foreground">Assigned to</dt>
                <dd className="mt-1 flex items-start gap-2 text-sm font-medium break-words">
                  {incident.assignedTo ? (
                    <>
                      <UserRound
                        className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span>{incident.assignedTo.name}</span>
                    </>
                  ) : (
                    <>
                      <UserX
                        className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span className="font-normal text-muted-foreground">Unassigned</span>
                    </>
                  )}
                </dd>
              </div>
            </dl>
          </section>

          <section
            className="rounded-xl border border-border bg-card p-5"
            aria-labelledby="details-heading"
          >
            <h2 id="details-heading" className="text-sm font-semibold">
              Record details
            </h2>
            <dl className="mt-4 space-y-3.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Status</dt>
                <dd>
                  <StatusBadge status={incident.status} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Priority</dt>
                <dd>
                  <PriorityBadge priority={incident.priority} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Category</dt>
                <dd>
                  <CategoryBadge category={incident.category} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Created (UTC)</dt>
                <dd className="mt-1 text-xs text-secondary-foreground">
                  {formatUtcDateTime(incident.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Updated (UTC)</dt>
                <dd className="mt-1 text-xs text-secondary-foreground">
                  {formatUtcDateTime(incident.updatedAt)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-border pt-3.5">
                <dt className="text-xs text-muted-foreground">Version</dt>
                <dd className="mono-id text-secondary-foreground">{incident.version}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
