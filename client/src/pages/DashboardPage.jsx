import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Layers,
  Plus,
  RefreshCw,
  UserCheck,
  UserX,
} from 'lucide-react';
import BreakdownList from '@/components/dashboard/BreakdownList';
import MetricCard from '@/components/dashboard/MetricCard';
import TrendChart from '@/components/dashboard/TrendChart';
import CategoryBadge from '@/components/common/CategoryBadge';
import EmptyState from '@/components/common/EmptyState';
import ErrorState from '@/components/common/ErrorState';
import PriorityBadge from '@/components/common/PriorityBadge';
import StatusBadge from '@/components/common/StatusBadge';
import UserAvatar from '@/components/common/UserAvatar';
import { DashboardSkeleton } from '@/components/common/Skeletons';
import { Button } from '@/components/ui/button';
import { useDashboardStats } from '@/hooks/useDashboardStats';
import { usePageTitle } from '@/hooks/usePageTitle';
import { staggerDelay } from '@/lib/motion';
import {
  CATEGORY_LABELS,
  INCIDENT_CATEGORIES,
  INCIDENT_PRIORITIES,
  INCIDENT_STATUSES,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from '@/utils/constants';
import { formatRelativeTime, formatUtcDateTime } from '@/utils/format';
import { cn } from '@/lib/utils';

const STATUS_BAR_COLORS = {
  reported: 'var(--status-reported)',
  investigating: 'var(--status-investigating)',
  monitoring: 'var(--status-monitoring)',
  resolved: 'var(--status-resolved)',
};

const PRIORITY_BAR_COLORS = {
  P1: 'var(--priority-p1)',
  P2: 'var(--priority-p2)',
  P3: 'var(--priority-p3)',
  P4: 'var(--priority-p4)',
};

function RecentIncidents({ incidents }) {
  return (
    <section className="surface-raised flex flex-col rounded-xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Recent incidents</h2>
          <p className="mt-1 text-xs text-muted-foreground">Five newest incidents</p>
        </div>
        <Link
          to="/incidents"
          className="inline-flex items-center gap-1 rounded-md text-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          View all
          <ArrowUpRight className="size-3" aria-hidden="true" />
        </Link>
      </div>

      {incidents.length === 0 ? (
        <EmptyState
          className="mt-4"
          compact
          illustration="inbox"
          title="No incidents yet"
          description="Created incidents appear here in newest-first order."
          action={
            <Button asChild size="sm" variant="outline">
              <Link to="/incidents/new" state={{ from: '/dashboard' }}>
                <Plus aria-hidden="true" />
                New incident
              </Link>
            </Button>
          }
        />
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {incidents.map((incident) => (
            <li key={incident.id}>
              <Link
                to={`/incidents/${incident.id}`}
                state={{ from: '/dashboard' }}
                className="group -mx-2 block rounded-lg px-2 py-3 transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="mono-id text-muted-foreground transition-colors group-hover:text-primary">
                    {incident.incidentNumber}
                  </span>
                  <span
                    className="text-[11px] text-muted-foreground"
                    title={formatUtcDateTime(incident.createdAt)}
                  >
                    {formatRelativeTime(incident.createdAt)}
                  </span>
                </div>
                <p className="mt-1 flex items-start justify-between gap-2 text-sm font-medium">
                  <span className="line-clamp-2 min-w-0">{incident.title}</span>
                  <ArrowUpRight
                    className="mt-0.5 size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={incident.status} />
                  <PriorityBadge priority={incident.priority} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="truncate">{incident.affectedService}</span>
                  <span aria-hidden="true">·</span>
                  {incident.assignedTo?.name ? (
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <UserAvatar
                        name={incident.assignedTo.name}
                        size="sm"
                        className="size-5 text-[9px]"
                      />
                      <span className="truncate">{incident.assignedTo.name}</span>
                    </span>
                  ) : (
                    <span>Unassigned</span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function DashboardPage() {
  usePageTitle('Dashboard');
  const { data, isPending, isError, error, isFetching, refetch, dataUpdatedAt } =
    useDashboardStats();

  const metrics = data
    ? [
        {
          key: 'total',
          label: 'Total incidents',
          value: data.total,
          helper: 'All incidents in the workspace',
          Icon: Layers,
          tone: 'primary',
          to: '/incidents',
        },
        {
          key: 'active',
          label: 'Active',
          value: data.active,
          helper: 'Reported, investigating or monitoring. Not resolved.',
          Icon: Activity,
          tone: 'info',
        },
        {
          key: 'resolved',
          label: 'Resolved',
          value: data.resolved,
          helper: 'Currently resolved incidents',
          Icon: CheckCircle2,
          tone: 'success',
          to: '/incidents?status=resolved',
        },
        {
          key: 'activeP1',
          label: 'Active P1',
          value: data.activeP1,
          helper: 'P1 incidents that are still open',
          Icon: AlertTriangle,
          tone: 'danger',
        },
        {
          key: 'unassignedActive',
          label: 'Unassigned active',
          value: data.unassignedActive,
          helper: 'Active incidents with no assignee',
          Icon: UserX,
          tone: 'warning',
          to: '/incidents?assignedTo=unassigned',
        },
        {
          key: 'activeAssignedToMe',
          label: 'Assigned to me',
          value: data.activeAssignedToMe,
          helper: 'Active incidents assigned to you',
          Icon: UserCheck,
          tone: 'primary',
          to: '/incidents?assignedTo=me',
        },
      ]
    : [];

  const statusRows = data
    ? INCIDENT_STATUSES.map((status) => ({
        key: status,
        label: <StatusBadge status={status} />,
        accessibleLabel: `${STATUS_LABELS[status]} incidents`,
        count: data.byStatus?.[status] ?? 0,
        to: `/incidents?status=${status}`,
        color: STATUS_BAR_COLORS[status],
      }))
    : [];

  const priorityRows = data
    ? INCIDENT_PRIORITIES.map((priority) => ({
        key: priority,
        label: <PriorityBadge priority={priority} showDescriptor />,
        accessibleLabel: `${priority} ${PRIORITY_LABELS[priority]} incidents`,
        count: data.byPriority?.[priority] ?? 0,
        to: `/incidents?priority=${priority}`,
        color: PRIORITY_BAR_COLORS[priority],
      }))
    : [];

  const categoryRows = data
    ? INCIDENT_CATEGORIES.map((category) => ({
        key: category,
        label: <CategoryBadge category={category} />,
        accessibleLabel: `${CATEGORY_LABELS[category]} incidents`,
        count: data.byCategory?.[category] ?? 0,
        to: `/incidents?category=${category}`,
        color: 'var(--primary)',
      }))
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="section-label">Team overview</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live incident totals and trends for the shared workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data && dataUpdatedAt ? (
            <span className="hidden text-[11px] text-muted-foreground sm:inline">
              Updated {formatRelativeTime(dataUpdatedAt)}
            </span>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching || isPending}
            aria-busy={isFetching}
          >
            <RefreshCw className={cn(isFetching && 'animate-spin')} aria-hidden="true" />
            {isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>
      </div>

      {isPending ? <DashboardSkeleton /> : null}

      {isError ? (
        <ErrorState
          error={error}
          title="Dashboard data is unavailable"
          message="The live incident statistics could not be loaded. No placeholder values are shown."
          onRetry={() => refetch()}
          retryLabel="Retry"
        />
      ) : null}

      {data && !isPending && !isError ? (
        <>
          {data.total === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-surface/50 px-4 py-4">
              <div>
                <p className="text-sm font-medium">No incidents yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Counts are zero until your team creates the first incident. Create one to start
                  the timeline.
                </p>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link to="/incidents/new" state={{ from: '/dashboard' }}>
                  <Plus aria-hidden="true" />
                  New incident
                </Link>
              </Button>
            </div>
          ) : null}

          <section aria-label="Incident metrics">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
              {metrics.map(({ key, ...metric }, index) => (
                <div
                  key={key}
                  className="enter-up"
                  style={{ animationDelay: `${staggerDelay(index)}ms` }}
                >
                  <MetricCard {...metric} />
                </div>
              ))}
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="surface-raised enter-up rounded-xl border border-border bg-card p-5 lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Seven-day incident trend</h2>
                  <p className="mt-1 text-xs text-muted-foreground">Daily incident counts in UTC</p>
                </div>
                <span className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground">
                  UTC
                </span>
              </div>
              <div className="mt-4">
                <TrendChart data={data.trend} />
              </div>
            </section>

            <div className="enter-up" style={{ animationDelay: '80ms' }}>
              <RecentIncidents incidents={data.recentIncidents ?? []} />
            </div>
          </div>

          <div
            className="enter-up grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            style={{ animationDelay: '120ms' }}
          >
            <BreakdownList
              title="Status breakdown"
              description="All incidents by current status"
              rows={statusRows}
              total={data.total}
              emptyMessage="No incidents yet. Status counts will appear here."
            />
            <BreakdownList
              title="Priority breakdown"
              description="All incidents by priority"
              rows={priorityRows}
              total={data.total}
              emptyMessage="No incidents yet. Priority counts will appear here."
            />
            <BreakdownList
              title="Category distribution"
              description="All incidents by category"
              rows={categoryRows}
              total={data.total}
              emptyMessage="No incidents yet. Category counts will appear here."
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
