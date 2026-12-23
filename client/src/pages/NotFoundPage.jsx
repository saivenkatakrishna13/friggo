import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, SearchX } from 'lucide-react';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/ui/button';
import { usePageTitle } from '@/hooks/usePageTitle';

export default function NotFoundPage() {
  usePageTitle('Page not found');
  const { status } = useAuth();

  return (
    <div className="mx-auto flex w-full max-w-5xl justify-center px-4 py-14 sm:px-6">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-7 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <SearchX className="size-5" aria-hidden="true" />
        </span>
        <p className="mt-5 text-xs font-semibold tracking-[0.12em] text-primary uppercase">404</p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you requested does not exist or may have been moved. Check the address or use one
          of the links below.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Button asChild>
            <Link to="/">
              <ArrowLeft aria-hidden="true" />
              Back to home
            </Link>
          </Button>
          {status === 'authenticated' ? (
            <Button asChild variant="outline">
              <Link to="/dashboard">
                Open dashboard
                <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link to="/status">System status</Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
