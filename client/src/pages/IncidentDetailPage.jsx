import { useCallback, useMemo, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  FileText,
  Loader2,
  MessageSquare,
  Pencil,
  SearchX,
  UserPlus,
  UserRound,
  UserX,
} from 'lucide-react';
import AssignIncidentDialog from '@/components/incidents/AssignIncidentDialog';
import EditIncidentDrawer from '@/components/incidents/EditIncidentDrawer';
import IncidentActivitySection from '@/components/incidents/IncidentActivitySection';
import IncidentLifecycle from '@/components/incidents/IncidentLifecycle';
import PrioritySelector from '@/components/incidents/PrioritySelector';
import ReopenIncidentDialog from '@/components/incidents/ReopenIncidentDialog';
import ResolveIncidentDialog from '@/components/incidents/ResolveIncidentDialog';
import StatusTransitionDialog from '@/components/incidents/StatusTransitionDialog';
import CategoryBadge from '@/components/common/CategoryBadge';
import ErrorState from '@/components/common/ErrorState';
import PriorityBadge from '@/components/common/PriorityBadge';
import Skeleton from '@/components/common/Skeleton';
import StatusBadge from '@/components/common/StatusBadge';
import UserAvatar from '@/components/common/UserAvatar';
import { Button } from '@/components/ui/button';
import { fetchIncident } from '@/api/incidents';
import {
  useActivityPageSync,
  useIncident,
  useIncidentActivitiesTimeline,
} from '@/hooks/useIncidents';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuth } from '@/auth/useAuth';
import { ACTIVITY_PAGE_LIMIT } from '@/utils/constants';
import { formatUtcDateTime } from '@/utils/format';
import {
  canEditIncident,
  canUpdatePriority,
  getAssignmentCapabilities,
} from '@/utils/incidentPermissions';
import {
  canEditNow,
  canUpdatePriorityNow,
  getResolvedRestriction,
  getWorkflowActions,
} from '@/utils/incidentWorkflow';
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
            <Skeleton className="h-4 w-26" />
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
        <span className="min-w-0">
          {person?.name ? name : <span className="font-normal text-muted-foreground">{name}</span>}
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
  return <IncidentWorkspace key={id} id={id} />;
}

function IncidentWorkspace({ id }) {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const validId = isValidObjectId(id);
  const back = getBackDetails(location, id);
  const activityPage = parseActivityPage(searchParams.get('activityPage'));

  const incidentQuery = useIncident(validId ? id : '');
  const timelineQuery = useIncidentActivitiesTimeline(validId ? id : '', {
    limit: ACTIVITY_PAGE_LIMIT,
    enabled: validId,
  });
  const incident = incidentQuery.data;

  // Pin each dialog to the version the user saw when they opened it.
  const [dialog, setDialog] = useState(null);
  const openDialog = (kind, action) => setDialog({ kind, action, incident });
  const closeDialog = () => setDialog(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const handleSyncedPages = useCallback(
    (nextPage) => {
      if (parseActivityPage(searchParams.get('activityPage')) === nextPage) {
        return;
      }
      setSearchParams(
        (previous) => {
          const current = parseActivityPage(previous.get('activityPage'));
          if (current === nextPage) {
            return previous;
          }
          const next = new URLSearchParams(previous);
          if (nextPage <= 1) {
            next.delete('activityPage');
          } else {
            next.set('activityPage', String(nextPage));
          }
          return next;
        },
        { replace: true }
      );
    },
    [searchParams, setSearchParams]
  );

  const timeline = useActivityPageSync(timelineQuery, activityPage, handleSyncedPages);

  const fetchLatest = useCallback(async () => {
    try {
      const fresh = await fetchIncident(id);
      if (fresh) {
        queryClient.setQueryData(['incidents', 'detail', id], fresh);
        queryClient.invalidateQueries({ queryKey: ['incidents', 'activities', id] });
        queryClient.invalidateQueries({ queryKey: ['incidents', 'list'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      }
      return fresh ?? null;
    } catch {
      return null;
    }
  }, [id, queryClient]);

  const workflowActions = useMemo(
    () => (incident ? getWorkflowActions(user, incident) : []),
    [incident, user]
  );

  usePageTitle(incident ? `${incident.incidentNumber} · Incident` : 'Incident');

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
  const resolvedRestriction = getResolvedRestriction(incident);
  const canEdit = canEditIncident(user, incident);
  const canEditActive = canEditNow(user, incident);
  const canPriority = canUpdatePriority(user, incident);
  const canPriorityActive = canUpdatePriorityNow(user, incident);
  const assignmentCaps = getAssignmentCapabilities(user, incident);
  const canAssignAction =
    assignmentCaps.canOpen ||
    assignmentCaps.canUnassignAny ||
    assignmentCaps.canUnassignSelf ||
    assignmentCaps.canAssignSelf;

  const activities = timeline.activities;
  const pagination = timeline.pagination;

  async function handleLoadMore() {
    if (loadingMore || !timelineQuery.hasNextPage) {
      return;
    }
    setLoadingMore(true);
    try {
      await timelineQuery.fetchNextPage();
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="space-y-4">
      <Link
        to={back.path}
        className="inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {back.label}
      </Link>

      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <li>
            <Link
              to="/dashboard"
              className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              Dashboard
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="size-3" />
          </li>
          <li>
            <Link
              to="/incidents"
              className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              Incidents
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="size-3" />
          </li>
          <li aria-current="page" className="mono-id text-foreground">
            {incident.incidentNumber}
          </li>
        </ol>
      </nav>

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
          <span className="font-medium break-words text-secondary-foreground">
            {incident.affectedService}
          </span>
        </p>
        {resolvedRestriction ? (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--success-border)] bg-[var(--success-surface)] px-3 py-2 text-xs text-secondary-foreground">
            <MessageSquare
              className="mt-0.5 size-3.5 shrink-0 text-[var(--success)]"
              aria-hidden="true"
            />
            {resolvedRestriction}
          </p>
        ) : null}
      </header>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-4 xl:col-start-1 xl:row-start-1">
          <IncidentLifecycle status={incident.status} />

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
        </div>

        <aside
          className="min-w-0 space-y-4 xl:col-start-2 xl:row-span-2 xl:row-start-1"
          aria-label="Incident actions and details"
        >
          <section
            className="rounded-xl border border-border bg-card p-5"
            aria-labelledby="actions-heading"
          >
            <h2 id="actions-heading" className="text-sm font-semibold">
              Actions
            </h2>

            {workflowActions.length > 0 ? (
              <div className="mt-3 space-y-2">
                {workflowActions.map((action) => {
                  const disabled = !action.allowed;
                  const isResolve = action.kind === 'resolve';
                  const isReopen = action.kind === 'reopen';
                  return (
                    <div key={action.id}>
                      <Button
                        type="button"
                        variant={isResolve || isReopen ? 'default' : 'outline'}
                        size="sm"
                        className="press-feedback w-full justify-start"
                        disabled={disabled}
                        aria-describedby={action.reason ? `action-${action.id}-reason` : undefined}
                        onClick={() => {
                          if (isResolve) {
                            openDialog('resolve');
                          } else if (isReopen) {
                            openDialog('reopen');
                          } else {
                            openDialog('status', action);
                          }
                        }}
                      >
                        <ArrowRight aria-hidden="true" />
                        {action.label}
                      </Button>
                      {action.reason ? (
                        <p
                          id={`action-${action.id}-reason`}
                          className="mt-1 text-[11px] text-muted-foreground"
                        >
                          {action.reason}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">
                {incident.status === 'resolved'
                  ? 'This incident is resolved. Only an admin, reporter or assignee can reopen it.'
                  : 'Only an admin or the current assignee can change the status.'}
              </p>
            )}

            <div className="mt-4 space-y-2 border-t border-border pt-4">
              {canEdit ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="press-feedback w-full justify-start"
                  onClick={() => openDialog('edit')}
                  disabled={!canEditActive}
                  aria-describedby={!canEditActive ? 'edit-disabled-reason' : undefined}
                >
                  <Pencil aria-hidden="true" />
                  Edit details
                </Button>
              ) : null}
              {!canEditActive && canEdit ? (
                <p id="edit-disabled-reason" className="text-[11px] text-muted-foreground">
                  Reopen the incident before editing its details.
                </p>
              ) : null}

              {canAssignAction ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="press-feedback w-full justify-start"
                  onClick={() => openDialog('assign')}
                  disabled={incident.status === 'resolved'}
                >
                  <UserPlus aria-hidden="true" />
                  {incident.assignedTo ? 'Change assignment' : 'Assign incident'}
                </Button>
              ) : null}

              {!canEdit && !canAssignAction && workflowActions.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  You can view this incident and add comments. Only an admin, the reporter or the
                  assignee can change it.
                </p>
              ) : null}
            </div>
          </section>

          <section
            className="rounded-xl border border-border bg-card p-5"
            aria-labelledby="priority-heading"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="priority-heading" className="text-sm font-semibold">
                Priority
              </h2>
              <PriorityBadge priority={incident.priority} showDescriptor />
            </div>
            <div className="mt-3">
              {canPriority ? (
                <PrioritySelector
                  incident={incident}
                  disabled={!canPriorityActive}
                  disabledReason={
                    canPriorityActive ? null : 'Reopen the incident to change its priority.'
                  }
                  onFetchLatest={fetchLatest}
                />
              ) : (
                <p className="text-xs text-muted-foreground">
                  Only an admin, the reporter or the assignee can change priority.
                </p>
              )}
            </div>
          </section>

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
              <div>
                <dt className="text-xs text-muted-foreground">Assigned to</dt>
                <dd className="mt-1 flex items-start gap-2 text-sm font-medium break-words">
                  {incident.assignedTo ? (
                    <>
                      <UserAvatar name={incident.assignedTo.name} size="sm" />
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
              <PersonRow
                label="Reported by"
                person={incident.reportedBy}
                emptyLabel="Unknown user"
                missingNote="The reporter record is not available."
              />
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
                <dt className="text-xs text-muted-foreground">Category</dt>
                <dd>
                  <CategoryBadge category={incident.category} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Affected service</dt>
                <dd className="mt-1 text-xs break-words text-secondary-foreground">
                  {incident.affectedService}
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

        <div className="min-w-0 xl:col-start-1 xl:row-start-2">
          <IncidentActivitySection
            incidentId={incident.id}
            incident={incident}
            timelineQuery={timelineQuery}
            activities={activities}
            pagination={pagination}
            onLoadMore={handleLoadMore}
            loadingMore={loadingMore}
          />
        </div>
      </div>

      {dialog?.kind === 'edit' ? (
        <EditIncidentDrawer
          open
          incident={dialog.incident}
          onClose={closeDialog}
          onFetchLatest={fetchLatest}
        />
      ) : null}
      {dialog?.kind === 'assign' ? (
        <AssignIncidentDialog
          open
          incident={dialog.incident}
          onClose={closeDialog}
          onFetchLatest={fetchLatest}
        />
      ) : null}
      {dialog?.kind === 'status' ? (
        <StatusTransitionDialog
          open
          key={dialog.action.id}
          incident={dialog.incident}
          action={dialog.action}
          onClose={closeDialog}
          onFetchLatest={fetchLatest}
          onRequestAssign={() => openDialog('assign')}
        />
      ) : null}
      {dialog?.kind === 'resolve' ? (
        <ResolveIncidentDialog
          open
          incident={dialog.incident}
          onClose={closeDialog}
          onFetchLatest={fetchLatest}
        />
      ) : null}
      {dialog?.kind === 'reopen' ? (
        <ReopenIncidentDialog
          open
          incident={dialog.incident}
          onClose={closeDialog}
          onFetchLatest={fetchLatest}
        />
      ) : null}

      {timelineQuery.isFetchingNextPage && !loadingMore ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          Loading more activity…
        </p>
      ) : null}
    </div>
  );
}
