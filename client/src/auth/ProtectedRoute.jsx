import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react';
import { useAuth } from '@/auth/useAuth';
import FullPageLoader from '@/components/common/FullPageLoader';
import PulseMark from '@/components/common/PulseMark';
import { Button } from '@/components/ui/button';
import { getErrorMessage, isOfflineError } from '@/utils/errors';

function SessionUnavailable({ error, onRetry, onSignOut }) {
  const offline = isOfflineError(error);
  const Icon = offline ? WifiOff : AlertTriangle;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6">
        <div className="flex items-center gap-2.5">
          <PulseMark className="size-8" />
          <span className="font-semibold tracking-tight">IncidentFlow</span>
        </div>
        <div className="mt-5 flex items-start gap-3" role="alert">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--warning-surface)] text-[var(--warning)]">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-lg font-semibold">Cannot verify your session</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {offline
                ? 'The IncidentFlow API is not reachable right now. Your saved tab session was kept. Check your connection and try again.'
                : 'The session check failed because of a temporary server problem. Your saved tab session was kept. Try again in a moment.'}
            </p>
            <p className="mt-2 text-xs break-words text-muted-foreground">
              {getErrorMessage(error)}
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button type="button" onClick={() => onRetry()}>
            <RefreshCw aria-hidden="true" />
            Try again
          </Button>
          <Button type="button" variant="outline" onClick={onSignOut}>
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function ProtectedRoute() {
  const { status, sessionError, retrySession, logout } = useAuth();
  const location = useLocation();

  if (status === 'checking') {
    return <FullPageLoader label="Verifying your session…" />;
  }

  if (status === 'unavailable') {
    return <SessionUnavailable error={sessionError} onRetry={retrySession} onSignOut={logout} />;
  }

  if (status !== 'authenticated') {
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={`/login?returnTo=${encodeURIComponent(returnTo)}`} replace />;
  }

  return <Outlet />;
}
