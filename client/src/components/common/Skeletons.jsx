import Skeleton from '@/components/common/Skeleton';
import { cn } from '@/lib/utils';

function SkeletonCard({ className }) {
  return (
    <div className={cn('rounded-xl border border-border bg-card', className)} aria-hidden="true" />
  );
}

/**
 * Six dashboard metric cards with the same footprint as the real cards.
 */
export function MetricCardsSkeleton({ count = 6 }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6" aria-hidden="true">
      {Array.from({ length: count }, (_item, index) => (
        <div key={index} className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-start justify-between gap-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="size-7 rounded-lg" />
          </div>
          <Skeleton className="mt-3 h-7 w-12" />
          <Skeleton className="mt-2 h-3 w-full" />
        </div>
      ))}
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <SkeletonCard className="p-5 lg:col-span-2">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-2 h-3 w-32" />
      <Skeleton className="mt-5 h-52 w-full" />
      <div className="mt-4 flex gap-4">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-3 w-16" />
      </div>
    </SkeletonCard>
  );
}

export function BreakdownSkeleton({ count = 3 }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
      {Array.from({ length: count }, (_item, index) => (
        <div key={index} className="rounded-xl border border-border bg-card p-5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-2 h-3 w-40" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 4 }, (_inner, innerIndex) => (
              <div key={innerIndex}>
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="mt-2 h-1.5 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function RecentIncidentsSkeleton() {
  return (
    <SkeletonCard className="p-5">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="mt-2 h-3 w-28" />
      <div className="mt-4 space-y-3" aria-hidden="true">
        {Array.from({ length: 4 }, (_item, index) => (
          <div key={index} className="rounded-lg border border-border/70 p-3">
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="mt-2 h-4 w-4/5" />
            <div className="mt-2.5 flex gap-2">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-14 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonCard>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <MetricCardsSkeleton />
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartSkeleton />
        <RecentIncidentsSkeleton />
      </div>
      <BreakdownSkeleton />
    </div>
  );
}

export function IncidentListSkeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      <div className="hidden rounded-xl border border-border bg-card xl:block">
        <div className="border-b border-border p-4">
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>
        {Array.from({ length: 5 }, (_item, index) => (
          <div
            key={index}
            className="flex items-center gap-4 border-b border-border p-4 last:border-b-0"
          >
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-full max-w-sm" />
            </div>
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-5 w-16 rounded-md" />
            <Skeleton className="h-5 w-24 rounded-md" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
      <div className="space-y-3 xl:hidden">
        {Array.from({ length: 3 }, (_item, index) => (
          <div key={index} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="mt-2.5 h-4 w-3/4" />
            <div className="mt-3 flex gap-2">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-12 rounded-md" />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function IncidentDetailSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex gap-2">
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-5 w-12 rounded-md" />
        </div>
        <Skeleton className="mt-4 h-7 w-3/4" />
        <Skeleton className="mt-3 h-4 w-48" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-4 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-5/6" />
            <Skeleton className="mt-2 h-4 w-2/3" />
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-36" />
            <div className="mt-4 space-y-4">
              {Array.from({ length: 3 }, (_item, index) => (
                <div key={index} className="flex gap-3">
                  <Skeleton className="size-7 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-28" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-4 h-4 w-full" />
            <Skeleton className="mt-3 h-4 w-full" />
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-4 h-4 w-full" />
            <Skeleton className="mt-3 h-4 w-4/5" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function TimelineSkeleton({ rows = 3 }) {
  return (
    <div className="space-y-5" aria-hidden="true">
      {Array.from({ length: rows }, (_item, index) => (
        <div key={index} className="flex gap-3">
          <Skeleton className="size-7 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-3 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EngineerListSkeleton({ rows = 4 }) {
  return (
    <div className="space-y-1.5 p-1" aria-hidden="true">
      {Array.from({ length: rows }, (_item, index) => (
        <div key={index} className="flex items-center gap-2.5 px-1.5 py-1.5">
          <Skeleton className="size-7 rounded-full" />
          <Skeleton className="h-3.5 w-32" />
        </div>
      ))}
    </div>
  );
}

export function SystemStatusSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_item, index) => (
          <div key={index} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="size-8 rounded-md" />
            </div>
            <Skeleton className="mt-3 h-5 w-28" />
            <Skeleton className="mt-2 h-3 w-36" />
          </div>
        ))}
      </div>
    </div>
  );
}
