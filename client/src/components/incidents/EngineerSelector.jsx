import { useEffect, useMemo, useRef, useState } from 'react';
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

const UNASSIGNED_OPTION_ID = 'unassigned';

/**
 * Searchable, accessible engineer selector. Uses GET /users/engineers with
 * server-side search and a small debounce. The listbox follows the standard
 * combobox keyboard model: Arrow keys move the active option, Home and End
 * jump, Enter selects, Escape clears the search.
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
  const [activeIndex, setActiveIndex] = useState(0);
  const debouncedSearch = useDebouncedValue(search, 250);
  const query = useEngineers({ search: debouncedSearch });
  const searchPending = search.trim() !== debouncedSearch.trim() || query.isFetching;
  const listboxId = `${id}-list`;
  const inputRef = useRef(null);

  const options = useMemo(
    () => (query.data ?? []).filter((engineer) => engineer && engineer.id !== excludeId),
    [query.data, excludeId]
  );

  const selected = options.find((engineer) => engineer.id === value) ?? null;

  // A name search should never highlight the unassign action.
  const showUnassign = allowUnassign && !search.trim();
  const optionIds = useMemo(
    () => [
      ...(showUnassign ? [UNASSIGNED_OPTION_ID] : []),
      ...options.map((engineer) => String(engineer.id)),
    ],
    [showUnassign, options]
  );

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, optionIds.length - 1));
  const activeId = searchPending ? null : (optionIds[safeActiveIndex] ?? null);

  useEffect(() => {
    if (!activeId) {
      return;
    }
    const option = document.getElementById(`${listboxId}-option-${activeId}`);
    option?.scrollIntoView({ block: 'nearest' });
  }, [activeId, listboxId]);

  function handleSelect(nextId) {
    if (disabled || searchPending) {
      return;
    }
    onChange(nextId);
  }

  function moveActive(step) {
    if (optionIds.length === 0) {
      return;
    }
    const current = Math.min(activeIndex, optionIds.length - 1);
    const next = current + step;
    if (next < 0) {
      setActiveIndex(optionIds.length - 1);
      return;
    }
    if (next > optionIds.length - 1) {
      setActiveIndex(0);
      return;
    }
    setActiveIndex(next);
  }

  function selectActive() {
    if (disabled || !activeId) {
      return;
    }
    handleSelect(activeId === UNASSIGNED_OPTION_ID ? null : activeId);
  }

  function handleKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveActive(1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveActive(-1);
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(Math.max(0, optionIds.length - 1));
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      selectActive();
      return;
    }
    if (event.key === 'Escape') {
      if (search.length > 0) {
        event.preventDefault();
        setSearch('');
        setActiveIndex(0);
        inputRef.current?.focus();
      }
    }
  }

  function optionClasses(isSelected, extra) {
    return cn(
      'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
      isSelected && 'bg-accent text-accent-foreground',
      extra
    );
  }

  return (
    <div className="space-y-2.5" aria-label={label} aria-labelledby={labelledBy}>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          ref={inputRef}
          id={id}
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search active engineers by name"
          className="pr-10 pl-9"
          maxLength={60}
          disabled={disabled}
          autoFocus={autoFocusSearch}
          autoComplete="off"
          role="combobox"
          aria-expanded="true"
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeId ? `${listboxId}-option-${activeId}` : undefined}
          aria-label={`Search ${label.toLowerCase()}s`}
        />
        {search ? (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setActiveIndex(0);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-7"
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
        id={listboxId}
        role="listbox"
        aria-label="Active engineers"
        aria-busy={query.isPending || searchPending}
        className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border bg-background/60 p-1.5"
      >
        {showUnassign ? (
          <button
            id={`${listboxId}-option-${UNASSIGNED_OPTION_ID}`}
            type="button"
            role="option"
            aria-selected={value === null}
            tabIndex={-1}
            onClick={() => handleSelect(null)}
            disabled={disabled || searchPending}
            className={optionClasses(
              value === null,
              activeId === UNASSIGNED_OPTION_ID && 'ring-2 ring-inset ring-ring'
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
                <span className="skeleton size-7 rounded-full bg-muted" />
                <span className="skeleton h-3.5 w-32 rounded bg-muted" />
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
                id={`${listboxId}-option-${engineer.id}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                onClick={() => handleSelect(engineer.id)}
                disabled={disabled || searchPending}
                className={optionClasses(
                  isSelected,
                  activeId === engineer.id && 'ring-2 ring-inset ring-ring'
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
      <p className="sr-only" aria-live="polite">
        {optionIds.length} option{optionIds.length === 1 ? '' : 's'} available. Use the arrow keys
        to move, Enter to select and Escape to clear the search.
      </p>
    </div>
  );
}
