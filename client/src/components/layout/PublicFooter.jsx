import { Link } from 'react-router-dom';
import PulseMark from '@/components/common/PulseMark';
import { useAuth } from '@/auth/useAuth';

export default function PublicFooter() {
  const { status } = useAuth();

  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <PulseMark className="mt-0.5 size-8" />
          <div>
            <p className="text-sm font-semibold tracking-tight">
              Incident<span className="text-primary">Flow</span>
            </p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Incident reporting, ownership and resolution in one workspace for engineering teams.
            </p>
          </div>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <Link
            to="/#platform"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            Platform
          </Link>
          <Link
            to="/#workflow"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            Workflow
          </Link>
          <Link
            to="/status"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            System status
          </Link>
          {status === 'authenticated' ? (
            <Link
              to="/dashboard"
              className="font-medium text-primary transition-colors hover:text-foreground"
            >
              Open dashboard
            </Link>
          ) : (
            <Link
              to="/login"
              className="font-medium text-primary transition-colors hover:text-foreground"
            >
              Sign in
            </Link>
          )}
        </nav>
      </div>
      <div className="border-t border-border/70">
        <div className="mx-auto w-full max-w-6xl px-4 py-4 text-xs text-muted-foreground sm:px-6">
          © 2026 IncidentFlow. Built for engineering teams.
        </div>
      </div>
    </footer>
  );
}
