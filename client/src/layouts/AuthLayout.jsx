import { useEffect } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { warmUpApi } from '@/api/health';
import PulseMark from '@/components/common/PulseMark';
import ThemeToggle from '@/components/common/ThemeToggle';

export default function AuthLayout() {
  // A free hosted API stops after inactivity. Start it while the visitor types.
  useEffect(() => {
    warmUpApi();
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <PulseMark className="size-8" />
            <span className="text-base font-semibold tracking-tight">
              Incident<span className="text-primary">Flow</span>
            </span>
          </Link>
          <div className="flex items-center gap-1">
            <Link
              to="/status"
              className="hidden rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
            >
              System status
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:px-6">
          <span>IncidentFlow · Incident reporting and resolution</span>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-md hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to home
          </Link>
        </div>
      </footer>
    </div>
  );
}
