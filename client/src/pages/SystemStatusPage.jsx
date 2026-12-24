import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Loader2,
  RefreshCw,
  Server,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import StatusItem from '@/components/common/StatusItem';
import { SystemStatusSkeleton } from '@/components/common/Skeletons';
import { useHealthStatus } from '@/hooks/useHealthStatus';
import { usePageTitle } from '@/hooks/usePageTitle';
import { cn } from '@/lib/utils';
import { formatUtcDateTime, formatUptime } from '@/utils/format';

const DATABASE_HTTP_STATUS = 503;
const EMPTY_VALUE = '—';

const PAGE_STATE = {
  LOADING: 'loading',
  HEALTHY: 'healthy',
  DATABASE_UNAVAILABLE: 'database-unavailable',
  API_UNAVAILABLE: 'api-unavailable',
};

const BANNER_STYLES = {
  [PAGE_STATE.HEALTHY]: {
    container: 'border-[var(--success-border)] bg-[var(--success-surface)] text-foreground',
    icon: 'text-[var(--success)]',
  },
  [PAGE_STATE.DATABASE_UNAVAILABLE]: {
    container: 'border-[var(--danger-border)] bg-[var(--danger-surface)] text-foreground',
    icon: 'text-[var(--danger)]',
  },
  [PAGE_STATE.API_UNAVAILABLE]: {
    container: 'border-[var(--danger-border)] bg-[var(--danger-surface)] text-foreground',
    icon: 'text-[var(--danger)]',
  },
};

function getPageState({ isPending, error, health }) {
  if (isPending) {
    return PAGE_STATE.LOADING;
  }

  if (error) {
    return error.status === DATABASE_HTTP_STATUS
      ? PAGE_STATE.DATABASE_UNAVAILABLE
      : PAGE_STATE.API_UNAVAILABLE;
  }

  if (!health) {
    return PAGE_STATE.API_UNAVAILABLE;
  }

  return health.database === 'connected' ? PAGE_STATE.HEALTHY : PAGE_STATE.DATABASE_UNAVAILABLE;
}

function SystemStatusBanner({ pageState, errorMessage }) {
  if (pageState === PAGE_STATE.LOADING) {
    return (
      <div
        className="enter-fade flex items-start gap-3 rounded-xl border border-border bg-surface-2 p-4 text-foreground"
        role="status"
      >
        <Loader2
          className="mt-0.5 size-5 shrink-0 animate-spin text-muted-foreground"
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-semibold">Checking system status</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Fetching live health information from the IncidentFlow API.
          </p>
        </div>
      </div>
    );
  }

  const messages = {
    [PAGE_STATE.HEALTHY]: {
      title: 'All systems operational',
      description: 'The IncidentFlow API and MongoDB are healthy.',
      Icon: CheckCircle2,
    },
    [PAGE_STATE.DATABASE_UNAVAILABLE]: {
      title: 'Database unavailable',
      description:
        errorMessage ||
        'The API is reachable, but the database is not connected. Incident data is not available.',
      Icon: AlertTriangle,
    },
    [PAGE_STATE.API_UNAVAILABLE]: {
      title: 'Backend unavailable',
      description:
        errorMessage || 'The IncidentFlow API did not respond. Check that the backend is running.',
      Icon: XCircle,
    },
  };

  const { title, description, Icon } = messages[pageState];
  const styles = BANNER_STYLES[pageState];
  const healthy = pageState === PAGE_STATE.HEALTHY;

  return (
    <div
      className={cn('enter-fade flex items-start gap-3 rounded-xl border p-4', styles.container)}
      role="status"
    >
      <Icon className={cn('mt-0.5 size-5 shrink-0', styles.icon)} aria-hidden="true" />
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold">
          {healthy ? (
            <span
              className="status-dot"
              data-live="true"
              style={{ '--dot-color': 'var(--success)' }}
              aria-hidden="true"
            />
          ) : null}
          {title}
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

/**
 * Illustration of the current connection state between the API and MongoDB.
 * It only reflects the latest health response, not a monitoring history.
 */
function ConnectionPath({ pageState, isApiReachable, isDatabaseConnected }) {
  const loading = pageState === PAGE_STATE.LOADING;
  const healthy = pageState === PAGE_STATE.HEALTHY;
  const apiColor = loading
    ? 'var(--muted-foreground)'
    : isApiReachable
      ? 'var(--success)'
      : 'var(--danger)';
  const databaseColor = loading
    ? 'var(--muted-foreground)'
    : isDatabaseConnected
      ? 'var(--success)'
      : isApiReachable
        ? 'var(--danger)'
        : 'var(--muted-foreground)';
  const linkColor = loading
    ? 'var(--border)'
    : healthy
      ? 'var(--success)'
      : isApiReachable
        ? 'var(--danger)'
        : 'var(--border)';

  const stateText = loading
    ? 'Checking the current connection from the API to the database.'
    : healthy
      ? 'The API is reachable and reports a connected database.'
      : isApiReachable
        ? 'The API is reachable but reports that the database is not connected.'
        : 'The API is not reachable, so the database state is unknown.';

  return (
    <div className="rounded-xl border border-border bg-background/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold tracking-[0.1em] text-muted-foreground uppercase">
          Connection path
        </p>
        <span className="text-[11px] text-muted-foreground">Latest health response</span>
      </div>
      <svg viewBox="0 0 480 112" className="mt-2 h-auto w-full" role="img" aria-label={stateText}>
        <title>{stateText}</title>
        <path d="M132 56h216" fill="none" stroke={linkColor} strokeWidth="1.4" opacity="0.35" />
        <path
          d="M132 56h216"
          fill="none"
          stroke={linkColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={healthy ? undefined : '5 8'}
          className={healthy ? 'process-path' : undefined}
          opacity={healthy ? 0.95 : 0.6}
        />

        <g transform="translate(28 18)">
          <rect
            width="104"
            height="76"
            rx="14"
            fill="var(--card)"
            stroke={apiColor}
            strokeOpacity="0.55"
          />
          <circle cx="24" cy="26" r="12" fill={apiColor} opacity="0.14" />
          <path d="M18 26h12M18 31h8" stroke={apiColor} strokeWidth="2" strokeLinecap="round" />
          <circle cx="84" cy="22" r="4" fill={apiColor} />
          <text x="18" y="58" fill="var(--foreground)" fontSize="11" fontWeight="600">
            API
          </text>
          <text x="18" y="72" fill="var(--muted-foreground)" fontSize="10">
            {loading ? 'Checking…' : isApiReachable ? 'Reachable' : 'Unavailable'}
          </text>
        </g>

        <g transform="translate(348 18)">
          <rect
            width="104"
            height="76"
            rx="14"
            fill="var(--card)"
            stroke={databaseColor}
            strokeOpacity="0.55"
          />
          <ellipse
            cx="24"
            cy="26"
            rx="10"
            ry="4"
            fill="none"
            stroke={databaseColor}
            strokeWidth="1.6"
          />
          <path
            d="M14 26v13c0 2.2 4.5 4 10 4s10-1.8 10-4V26"
            fill="none"
            stroke={databaseColor}
            strokeWidth="1.6"
            opacity="0.85"
          />
          <circle cx="84" cy="22" r="4" fill={databaseColor} />
          <text x="16" y="58" fill="var(--foreground)" fontSize="11" fontWeight="600">
            MongoDB
          </text>
          <text x="16" y="72" fill="var(--muted-foreground)" fontSize="10">
            {loading
              ? 'Checking…'
              : isDatabaseConnected
                ? 'Connected'
                : isApiReachable
                  ? 'Unavailable'
                  : 'Unknown'}
          </text>
        </g>
      </svg>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
        This diagram shows the current connection state from the latest health check. No latency or
        historical availability is measured.
      </p>
    </div>
  );
}

export default function SystemStatusPage() {
  usePageTitle('System status');
  const { data, error, isPending, isFetching, refetch, dataUpdatedAt, errorUpdatedAt } =
    useHealthStatus();

  // TanStack Query keeps previous data when a refresh fails. Ignore that data
  // after an error so stale values are never shown as current health.
  const health = error ? null : data?.data;
  const pageState = getPageState({ isPending, error, health });
  const isLoading = pageState === PAGE_STATE.LOADING;

  const isApiReachable =
    pageState === PAGE_STATE.HEALTHY || pageState === PAGE_STATE.DATABASE_UNAVAILABLE;
  const isDatabaseConnected = pageState === PAGE_STATE.HEALTHY && health?.database === 'connected';
  const lastCheckedAt = Math.max(dataUpdatedAt || 0, errorUpdatedAt || 0);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="enter-up space-y-1">
        <p className="section-label">Live health</p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">System Status</h1>
        <p className="text-sm text-muted-foreground">
          Live health of the IncidentFlow API and database.
        </p>
      </div>

      <Card className="surface-raised enter-up gap-5 border-border py-5 shadow-none">
        <CardHeader>
          <CardTitle as="h2" className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-accent text-primary">
              <Server className="size-4" aria-hidden="true" />
            </span>
            Service health
          </CardTitle>
          <CardDescription>Live values reported by the IncidentFlow service.</CardDescription>
          <CardAction>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              aria-busy={isFetching}
            >
              <RefreshCw className={cn(isFetching && 'animate-spin')} aria-hidden="true" />
              {isFetching ? 'Refreshing…' : 'Refresh status'}
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="space-y-5">
          <SystemStatusBanner pageState={pageState} errorMessage={error?.message} />

          <ConnectionPath
            pageState={pageState}
            isApiReachable={isApiReachable}
            isDatabaseConnected={isDatabaseConnected}
          />

          {isLoading ? (
            <SystemStatusSkeleton />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatusItem
                icon={Server}
                label="API connection"
                value={isApiReachable ? 'Connected' : 'Unavailable'}
                description={
                  isApiReachable ? 'Health endpoint responded' : 'No response from the backend'
                }
                tone={isApiReachable ? 'success' : 'danger'}
                live={isApiReachable}
              />

              <StatusItem
                icon={Database}
                label="MongoDB"
                value={
                  isApiReachable ? (isDatabaseConnected ? 'Connected' : 'Unavailable') : 'Unknown'
                }
                description={
                  isApiReachable && !isDatabaseConnected
                    ? 'Reported by the API as not connected'
                    : isApiReachable
                      ? 'Reported by the API as connected'
                      : 'The database state cannot be checked'
                }
                tone={
                  isApiReachable && isDatabaseConnected
                    ? 'success'
                    : isApiReachable
                      ? 'danger'
                      : 'neutral'
                }
                live={isApiReachable && isDatabaseConnected}
              />

              <StatusItem
                icon={Clock}
                label="Server uptime"
                value={error ? EMPTY_VALUE : health ? formatUptime(health.uptime) : EMPTY_VALUE}
                description={error || !health ? undefined : 'Time since the service started'}
                tone="neutral"
              />

              <StatusItem
                icon={RefreshCw}
                label="Last checked (UTC)"
                value={lastCheckedAt ? formatUtcDateTime(lastCheckedAt) : EMPTY_VALUE}
                description={error ? 'Last refresh failed' : undefined}
                tone="neutral"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            {error && error.status ? (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                HTTP status: {error.status}
              </Badge>
            ) : (
              <span className="text-[11px] text-muted-foreground">
                Values come from the latest GET /health response. No history is stored.
              </span>
            )}
            {error ? (
              <span className="text-[11px] text-muted-foreground">
                Stale health values are hidden after a failed refresh.
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
