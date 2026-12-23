import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Inbox, Plus, RefreshCw, SearchX } from 'lucide-react';
import { useAuth } from '@/auth/useAuth';
import ErrorState from '@/components/common/ErrorState';
import PaginationControls from '@/components/common/PaginationControls';
import Skeleton from '@/components/common/Skeleton';
import IncidentCards from '@/components/incidents/IncidentCards';
import IncidentFilters from '@/components/incidents/IncidentFilters';
import IncidentTable from '@/components/incidents/IncidentTable';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { useEngineers } from '@/hooks/useEngineers';
import { useIncidents } from '@/hooks/useIncidents';
import { usePageTitle } from '@/hooks/usePageTitle';
import { DEFAULT_LIST_STATE, LIST_PAGE_LIMITS } from '@/utils/constants';
import { formatCount } from '@/utils/format';
import { clearListFilters, readIncidentListState } from '@/utils/incidentQuery';
import { validateDateRange } from '@/utils/validation';
import { cn } from '@/lib/utils';

function ListSkeleton() {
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
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
      <div className="space-y-3 xl:hidden">
        {Array.from({ length: 3 }, (_item, index) => (
          <div key={index} className="rounded-xl border border-border bg-card p-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-2 h-4 w-3/4" />
            <div className="mt-3 flex gap-2">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-5 w-12" />
            </div>
            <Skeleton className="mt-3 h-3 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function IncidentsPage() {
  usePageTitle('Incidents');
  const { user } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const listState = useMemo(() => readIncidentListState(searchParams), [searchParams]);
  const listPath = `${location.pathname}${location.search}`;

  const [searchInput, setSearchInput] = useState(listState.search);
  const [fromInput, setFromInput] = useState(listState.from);
  const [toInput, setToInput] = useState(listState.to);
  const [dateErrors, setDateErrors] = useState(listState.dateErrors);

  const lastUrlSearchRef = useRef(listState.search);
  const lastUrlDatesRef = useRef({ from: listState.from, to: listState.to });

  useEffect(() => {
    if (listState.search !== lastUrlSearchRef.current) {
      lastUrlSearchRef.current = listState.search;
      setSearchInput(listState.search);
    }
  }, [listState.search]);

  useEffect(() => {
    const previous = lastUrlDatesRef.current;
    if (listState.from !== previous.from || listState.to !== previous.to) {
      lastUrlDatesRef.current = { from: listState.from, to: listState.to };
      setFromInput(listState.from);
      setToInput(listState.to);
      setDateErrors(listState.dateErrors);
    }
  }, [listState.from, listState.to, listState.dateErrors]);

  const updateParams = useCallback(
    (changes, { resetPage = true, replace = false } = {}) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);

          for (const [key, value] of Object.entries(changes)) {
            if (value === undefined || value === null || value === '') {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          }

          if (resetPage) {
            next.delete('page');
          }

          if (next.get('sortBy') === DEFAULT_LIST_STATE.sortBy) {
            next.delete('sortBy');
          }
          if (next.get('order') === DEFAULT_LIST_STATE.order) {
            next.delete('order');
          }
          if (next.get('limit') === String(DEFAULT_LIST_STATE.limit)) {
            next.delete('limit');
          }
          if (next.get('page') === '1') {
            next.delete('page');
          }

          return next;
        },
        { replace }
      );
    },
    [setSearchParams]
  );

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === listState.search) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      if (trimmed.length > 100) {
        return;
      }
      updateParams({ search: trimmed || undefined }, { resetPage: true, replace: true });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [searchInput, listState.search, updateParams]);

  const incidentsQuery = useIncidents(
    {
      page: listState.page,
      limit: listState.limit,
      search: listState.search,
      status: listState.status,
      priority: listState.priority,
      category: listState.category,
      assignedTo: listState.assignedTo,
      reportedBy: listState.reportedBy,
      from: listState.from,
      to: listState.to,
      sortBy: listState.sortBy,
      order: listState.order,
    },
    { enabled: !listState.hasDateErrors && Object.keys(dateErrors).length === 0 }
  );

  const engineersQuery = useEngineers();

  const engineerOptions = useMemo(
    () => (engineersQuery.data ?? []).filter((engineer) => engineer && engineer.id !== user?.id),
    [engineersQuery.data, user?.id]
  );

  function handleSearchChange(value) {
    setSearchInput(value);
  }

  function handleFilterChange(key, value) {
    updateParams({ [key]: value || undefined }, { resetPage: true });
  }

  function handleDateChange(field, value) {
    const nextFrom = field === 'from' ? value : fromInput;
    const nextTo = field === 'to' ? value : toInput;

    if (field === 'from') {
      setFromInput(value);
    } else {
      setToInput(value);
    }

    const nextErrors = validateDateRange(nextFrom, nextTo);
    setDateErrors(nextErrors);

    if (Object.keys(nextErrors).length === 0) {
      updateParams({ from: nextFrom || undefined, to: nextTo || undefined }, { resetPage: true });
    }
  }

  function handleSortChange(key, value) {
    const defaultValue = DEFAULT_LIST_STATE[key];
    updateParams({ [key]: value === defaultValue ? undefined : value }, { resetPage: true });
  }

  function handleLimitChange(value) {
    const nextLimit = Number(value);
    updateParams(
      {
        limit: nextLimit === DEFAULT_LIST_STATE.limit ? undefined : nextLimit,
      },
      { resetPage: true }
    );
  }

  function handlePageChange(nextPage) {
    updateParams({ page: nextPage <= 1 ? undefined : nextPage }, { resetPage: false });
  }

  function handleClearFilters() {
    setSearchInput('');
    setFromInput('');
    setToInput('');
    setDateErrors({});
    lastUrlSearchRef.current = '';
    lastUrlDatesRef.current = { from: '', to: '' };
    setSearchParams(clearListFilters(searchParams), { replace: false });
  }

  const hasDateIssue = listState.hasDateErrors || Object.keys(dateErrors).length > 0;
  const data = incidentsQuery.data;
  const pagination = data?.pagination;
  const incidents = data?.incidents ?? [];
  const totalItems = pagination?.totalItems ?? 0;
  const startItem =
    totalItems === 0 ? 0 : Math.min(totalItems, (listState.page - 1) * listState.limit + 1);
  const endItem = totalItems === 0 ? 0 : Math.min(totalItems, listState.page * listState.limit);
  const currentPage = pagination?.page ?? listState.page;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="section-label">Shared queue</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Incidents</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Search and filter the team incident queue. Open an incident to view details and its
            timeline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => incidentsQuery.refetch()}
            disabled={incidentsQuery.isFetching || incidentsQuery.isPending || hasDateIssue}
            aria-busy={incidentsQuery.isFetching}
          >
            <RefreshCw
              className={cn(incidentsQuery.isFetching && 'animate-spin')}
              aria-hidden="true"
            />
            {incidentsQuery.isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
          <Button asChild size="sm">
            <Link to="/incidents/new" state={{ from: listPath }}>
              <Plus aria-hidden="true" />
              New incident
            </Link>
          </Button>
        </div>
      </div>

      <IncidentFilters
        values={{
          search: searchInput,
          status: listState.status,
          priority: listState.priority,
          category: listState.category,
          assignedTo: listState.assignedTo,
          reportedBy: listState.reportedBy,
          from: fromInput,
          to: toInput,
          sortBy: listState.sortBy,
          order: listState.order,
        }}
        dateErrors={dateErrors}
        engineers={engineerOptions}
        engineersLoading={engineersQuery.isPending}
        engineersError={engineersQuery.isError ? engineersQuery.error : null}
        onRetryEngineers={() => engineersQuery.refetch()}
        onSearchChange={handleSearchChange}
        onFilterChange={handleFilterChange}
        onDateChange={handleDateChange}
        onSortChange={handleSortChange}
        onClearFilters={handleClearFilters}
        hasActiveFilters={listState.hasActiveFilters}
      />

      {hasDateIssue ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-surface)] p-4"
        >
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-[var(--warning)]"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold">Check the date range</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Fix the From or To date above to load incidents. End date cannot be earlier than start
              date, and both dates must be real UTC calendar dates.
            </p>
          </div>
        </div>
      ) : null}

      {!hasDateIssue && incidentsQuery.isPending ? <ListSkeleton /> : null}

      {!hasDateIssue && incidentsQuery.isError ? (
        <ErrorState
          error={incidentsQuery.error}
          title="Incidents could not be loaded"
          message="The incident queue is unavailable right now. No placeholder records are shown."
          onRetry={() => incidentsQuery.refetch()}
          retryLabel="Retry"
        />
      ) : null}

      {!hasDateIssue && !incidentsQuery.isPending && !incidentsQuery.isError ? (
        <section aria-label="Incident results" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {totalItems > 0 && incidents.length > 0 ? (
                <>
                  Showing{' '}
                  <span className="font-medium text-foreground">
                    {startItem}–{endItem}
                  </span>{' '}
                  of <span className="font-medium text-foreground">{formatCount(totalItems)}</span>{' '}
                  {listState.hasActiveFilters ? 'matching ' : ''}incident
                  {totalItems === 1 ? '' : 's'}
                </>
              ) : totalItems > 0 && incidents.length === 0 ? (
                <>
                  {formatCount(totalItems)} matching incident{totalItems === 1 ? '' : 's'}, but this
                  page is empty.
                </>
              ) : null}
            </p>
            {incidentsQuery.isFetching ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <RefreshCw className="size-3 animate-spin" aria-hidden="true" />
                Updating…
              </span>
            ) : null}
          </div>

          {incidents.length === 0 ? (
            totalItems > 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface/40 px-4 py-10 text-center">
                <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <SearchX className="size-5" aria-hidden="true" />
                </span>
                <h2 className="mt-3 text-sm font-semibold">No incidents on this page</h2>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  There are matching incidents, but none on page {currentPage}. Go to the first page
                  to see them.
                </p>
                <Button
                  type="button"
                  size="sm"
                  className="mt-4"
                  onClick={() => handlePageChange(1)}
                >
                  Go to first page
                </Button>
              </div>
            ) : listState.hasActiveFilters ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface/40 px-4 py-10 text-center">
                <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <SearchX className="size-5" aria-hidden="true" />
                </span>
                <h2 className="mt-3 text-sm font-semibold">No incidents match your filters</h2>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  Try a different search, widen the date range or clear filters to see the full
                  queue.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={handleClearFilters}
                >
                  Clear filters
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface/40 px-4 py-10 text-center">
                <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <Inbox className="size-5" aria-hidden="true" />
                </span>
                <h2 className="mt-3 text-sm font-semibold">No incidents yet</h2>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  Create the first incident to start the shared record for your team.
                </p>
                <Button asChild size="sm" className="mt-4">
                  <Link to="/incidents/new" state={{ from: listPath }}>
                    <Plus aria-hidden="true" />
                    New incident
                  </Link>
                </Button>
              </div>
            )
          ) : (
            <>
              <IncidentTable incidents={incidents} listPath={listPath} />
              <IncidentCards incidents={incidents} listPath={listPath} />
            </>
          )}

          {pagination && totalItems > 0 ? (
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <label htmlFor="incident-page-size" className="text-xs text-muted-foreground">
                  Rows per page
                </label>
                <Select
                  id="incident-page-size"
                  value={String(listState.limit)}
                  onChange={(event) => handleLimitChange(event.target.value)}
                  className="h-11 w-[76px] text-xs sm:h-8"
                >
                  {LIST_PAGE_LIMITS.map((limit) => (
                    <option key={limit} value={limit}>
                      {limit}
                    </option>
                  ))}
                </Select>
              </div>
              <PaginationControls
                page={currentPage}
                totalPages={pagination.totalPages}
                hasPreviousPage={pagination.hasPreviousPage}
                hasNextPage={pagination.hasNextPage}
                onPageChange={handlePageChange}
                disabled={incidentsQuery.isFetching}
                label="Incident list pagination"
              />
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
