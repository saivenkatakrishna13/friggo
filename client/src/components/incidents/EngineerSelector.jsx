import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Search, UserRound, X } from 'lucide-react';
import ErrorState from '@/components/common/ErrorState';
import UserAvatar from '@/components/common/UserAvatar';
import { Input } from '@/components/ui/input';
import { useEngineers } from '@/hooks/useEngineers';
import { cn } from '@/lib/utils';

function useDebouncedValue(value, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * Searchable, accessible engineer selector. Uses GET /users/engineers with
 * server-side search and a small debounce.
 */
export default function EngineerSelector({
  id = 'engineer-selector',
  value,
  onChange,
  excludeId = null,
  allowUnassign = false,
  unassignLabel = 'Unassigned',
  currentAssigneeId = null,
  disabled = false,
  label = 'Engineer',
  labelledBy,
  autoFocusSearch = false,
}) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const query = useEngineers({ search: debouncedSearch });
  const searchPending = search.trim() !== debouncedSearch.trim() || query.isFetching;

  const options = useMemo(
    () => (query.data ?? []).filter((engineer) => engineer && engineer.id !== excludeId),
    [query.data, excludeId]
  );

  const selected = options.find((engineer) => engineer.id === value) ?? null;

  function handleSelect(nextId) {
    if (disabled) {
      return;
    }
    onChange(nextId);
  }

  return (
    <div className="space-y-2.5" aria-label={label} aria-labelledby={labelledBy}>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id={id}
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search active engineers by name"
          className="pl-9"
          maxLength={60}
          disabled={disabled}
          autoFocus={autoFocusSearch}
          autoComplete="off"
          aria-label={`Search ${label.toLowerCase()}s`}
          aria-controls={`${id}-list`}
        />
        {search ? (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {selected ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <UserAvatar name={selected.name} size="sm" tone="primary" />
          Selected: <span className="font-medium text-foreground">{selected.name}</span>
        </p>
      ) : null}

      {query.isError ? (
        <ErrorState
          error={query.error}
          title="Engineers could not be loaded"
          message="Active engineers are unavailable right now."
          onRetry={() => query.refetch()}
          retryLabel="Retry"
          compact
        />
      ) : null}

      <div
        id={`${id}-list`}
        role="listbox"
        aria-label="Active engineers"
        aria-busy={query.isPending || searchPending}
        className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border bg-background/60 p-1.5"
      >
        {allowUnassign ? (
          <button
            type="button"
            role="option"
            aria-selected={value === null}
            onClick={() => handleSelect(null)}
            disabled={disabled}
            className={cn(
              'flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
              value === null && 'bg-accent text-accent-foreground'
            )}
          >
            <span className="flex size-7 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <X className="size-3.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 truncate font-medium">{unassignLabel}</span>
            {value === null ? <Check className="size-4 text-primary" aria-hidden="true" /> : null}
          </button>
        ) : null}

        {query.isPending ? (
          <div className="space-y-1.5 p-1" aria-hidden="true">
            {Array.from({ length: 4 }, (_item, index) => (
              <div key={index} className="flex items-center gap-2.5 px-1.5 py-1.5">
                <span className="size-7 animate-pulse rounded-full bg-muted" />
                <span className="h-3.5 w-32 animate-pulse rounded bg-muted" />
              </div>
            ))}
            <span className="sr-only">Loading active engineers…</span>
          </div>
        ) : null}

        {!query.isPending && options.length === 0 && !query.isError ? (
          <div className="flex items-center gap-2 px-2.5 py-4 text-sm text-muted-foreground">
            {searchPending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <UserRound className="size-4" aria-hidden="true" />
            )}
            <span>
              {searchPending
                ? 'Searching engineers…'
                : search.trim()
                  ? 'No active engineers match this search.'
                  : 'No active engineers are available.'}
            </span>
          </div>
        ) : null}

        {!query.isPending &&
          options.map((engineer) => {
            const isSelected = engineer.id === value;
            const isCurrent = engineer.id === (currentAssigneeId ?? null);
            return (
              <button
                key={engineer.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelect(engineer.id)}
                disabled={disabled}
                className={cn(
                  'flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
                  isSelected && 'bg-accent text-accent-foreground'
                )}
              >
                <UserAvatar name={engineer.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{engineer.name}</span>
                  {isCurrent ? (
                    <span className="block text-[11px] text-muted-foreground">
                      Current assignee
                    </span>
                  ) : null}
                </span>
                {isSelected ? <Check className="size-4 text-primary" aria-hidden="true" /> : null}
              </button>
            );
          })}
      </div>
    </div>
  );
}
