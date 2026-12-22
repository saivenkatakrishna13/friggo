import { Outlet } from 'react-router-dom';
import { Activity } from 'lucide-react';

export default function MainLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Activity className="size-5" aria-hidden="true" />
            </span>
            <div className="leading-tight">
              <p className="text-base font-semibold tracking-tight text-slate-900">IncidentFlow</p>
              <p className="text-xs text-muted-foreground">Cloud Incident Management System</p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <Outlet />
      </main>

      <footer className="border-t bg-card">
        <div className="mx-auto w-full max-w-5xl px-4 py-4 text-xs text-muted-foreground sm:px-6">
          IncidentFlow · Cloud Incident Management System
        </div>
      </footer>
    </div>
  );
}
