import { Link } from 'react-router-dom';
import { ArrowLeft, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export default function NotFoundPage() {
  return (
    <div className="flex justify-center py-10">
      <Card className="w-full max-w-md">
        <CardContent className="flex flex-col items-center px-6 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <SearchX className="size-6" aria-hidden="true" />
          </span>
          <p className="mt-5 text-sm font-semibold text-primary">404</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Page not found
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The page you requested does not exist or may have been moved.
          </p>
          <Button asChild className="mt-6">
            <Link to="/">
              <ArrowLeft />
              Back to system status
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
