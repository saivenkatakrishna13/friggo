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
import { useHealthStatus } from '@/hooks/useHealthStatus';
import { usePageTitle } from '@/hooks/usePageTitle';
import { cn } from '@/lib/utils';
import { formatTimestamp, formatUptime } from '@/utils/format';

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
        className="flex items-start gap-3 rounded-lg border border-border bg-surface-2 p-4 text-foreground"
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

  return (
    <div
      className={cn('flex items-start gap-3 rounded-lg border p-4', styles.container)}
      role="status"
    >
      <Icon className={cn('mt-0.5 size-5 shrink-0', styles.icon)} aria-hidden="true" />
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      </div>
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
      <div className="space-y-1">
        <p className="section-label">Live health</p>
        <h1 className="text-2xl font-semibold tracking-tight">System Status</h1>
        <p className="text-sm text-muted-foreground">
          Live health of the IncidentFlow API and database.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Server className="size-4 text-primary" aria-hidden="true" />
            Service health
          </CardTitle>
          <CardDescription>
            Data comes from <code className="font-mono text-xs">GET /api/v1/health</code>.
          </CardDescription>
          <CardAction>
            <Button
              type="button"
              variant="outline"
              onClick={() => refetch()}
              disabled={isFetching}
              aria-busy={isFetching}
            >
              <RefreshCw className={cn(isFetching && 'animate-spin')} aria-hidden="true" />
              {isFetching ? 'Refreshing…' : 'Refresh Status'}
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="space-y-5">
          <SystemStatusBanner pageState={pageState} errorMessage={error?.message} />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatusItem
              icon={Server}
              label="API connection"
              value={isLoading ? 'Checking…' : isApiReachable ? 'Connected' : 'Unavailable'}
              description={
                isApiReachable ? undefined : isLoading ? undefined : 'No response from the backend'
              }
              tone={isLoading ? 'neutral' : isApiReachable ? 'success' : 'danger'}
            />

            <StatusItem
              icon={Database}
              label="MongoDB"
              value={
                isLoading
                  ? 'Checking…'
                  : isApiReachable
                    ? isDatabaseConnected
                      ? 'Connected'
                      : 'Unavailable'
                    : 'Unknown'
              }
              description={
                isApiReachable && !isDatabaseConnected
                  ? 'Reported by the API as not connected'
                  : undefined
              }
              tone={
                isLoading
                  ? 'neutral'
                  : isApiReachable && isDatabaseConnected
                    ? 'success'
                    : isApiReachable
                      ? 'danger'
                      : 'neutral'
              }
            />

            <StatusItem
              icon={Clock}
              label="Server uptime"
              value={error ? EMPTY_VALUE : health ? formatUptime(health.uptime) : EMPTY_VALUE}
              description={error || !health ? undefined : 'Time since the API process started'}
              tone="neutral"
            />

            <StatusItem
              icon={RefreshCw}
              label="Last checked"
              value={lastCheckedAt ? formatTimestamp(lastCheckedAt) : EMPTY_VALUE}
              description={error ? 'Last refresh failed' : undefined}
              tone="neutral"
            />
          </div>

          {error && error.status ? (
            <Badge variant="outline" className="font-normal text-muted-foreground">
              HTTP status: {error.status}
            </Badge>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
