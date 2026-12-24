import { Link } from 'react-router-dom';
import PulseMark from '@/components/common/PulseMark';
import { useAuth } from '@/auth/useAuth';

export default function PublicFooter() {
  const { status } = useAuth();

  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-9 sm:px-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex items-start gap-3">
          <PulseMark className="mt-0.5 size-8" />
          <div>
            <p className="text-sm font-semibold tracking-tight">
              Incident<span className="text-primary">Flow</span>
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
              Incident reporting, ownership and resolution in one workspace for engineering teams.
            </p>
          </div>
        </div>

        <nav aria-label="Footer" className="text-sm">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
            Product
          </p>
          <ul className="mt-3 space-y-2">
            <li>
              <Link
                to="/#platform"
                className="rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                Platform
              </Link>
            </li>
            <li>
              <Link
                to="/#workflow"
                className="rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                Workflow
              </Link>
            </li>
            <li>
              <Link
                to="/status"
                className="rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                System status
              </Link>
            </li>
          </ul>
        </nav>

        <div className="text-sm">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
            Workspace
          </p>
          <ul className="mt-3 space-y-2">
            {status === 'authenticated' ? (
              <li>
                <Link
                  to="/dashboard"
                  className="rounded-sm font-medium text-primary transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  Open dashboard
                </Link>
              </li>
            ) : (
              <>
                <li>
                  <Link
                    to="/login"
                    className="rounded-sm font-medium text-primary transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    Sign in
                  </Link>
                </li>
                <li>
                  <Link
                    to="/register"
                    className="rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    Create an account
                  </Link>
                </li>
              </>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-border/70">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:px-6">
          <span>© 2026 IncidentFlow. Built for engineering teams.</span>
          <span className="font-mono text-[10px] tracking-wide">Shared incident record</span>
        </div>
      </div>
    </footer>
  );
}
