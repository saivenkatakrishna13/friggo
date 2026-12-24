import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Command,
  LayoutDashboard,
  ListChecks,
  Loader2,
  Moon,
  Plus,
  Search,
  Sun,
} from 'lucide-react';
import PriorityBadge from '@/components/common/PriorityBadge';
import StatusBadge from '@/components/common/StatusBadge';
import { useIncidents } from '@/hooks/useIncidents';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTheme } from '@/theme/useTheme';
import { cn } from '@/lib/utils';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

function matchesQuery(text, query) {
  const haystack = String(text ?? '').toLowerCase();
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  return tokens.every((token) => haystack.includes(token));
}

/**
 * Keyboard-first command palette (Cmd/Ctrl + K). Navigation actions use
 * existing routes. Incident search uses the existing GET /incidents endpoint
 * through useIncidents, so the server applies the user's permissions.
 */
export default function CommandPalette({ open, onClose }) {
  if (!open) {
    return null;
  }
  return <PaletteSession onClose={onClose} />;
}

function PaletteSession({ onClose }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const debouncedQuery = useDebouncedValue(query, 220);
  const inputRef = useRef(null);
  const panelRef = useRef(null);
  const previousFocusRef = useRef(null);
  const listId = useId();

  const trimmedQuery = query.trim();
  const trimmedDebounced = debouncedQuery.trim();
  const searchReady = trimmedDebounced.length > 0;
  const searchPending = trimmedQuery !== trimmedDebounced;
  const fromPath = `${location.pathname}${location.search}`;

  const incidentsQuery = useIncidents(
    {
      search: trimmedDebounced,
      limit: 6,
      sortBy: 'createdAt',
      order: 'desc',
    },
    { enabled: searchReady }
  );

  const actions = useMemo(() => {
    const isDark = theme === 'dark';
    return [
      {
        id: 'action:dashboard',
        group: 'Navigate',
        label: 'Go to Dashboard',
        description: 'Metrics, trend and recent incidents',
        keywords: 'home overview stats dashboard',
        Icon: LayoutDashboard,
        onSelect: () => navigate('/dashboard'),
      },
      {
        id: 'action:incidents',
        group: 'Navigate',
        label: 'Go to Incidents',
        description: 'Open the shared incident queue',
        keywords: 'list queue incidents search filter',
        Icon: ListChecks,
        onSelect: () => navigate('/incidents'),
      },
      {
        id: 'action:new',
        group: 'Actions',
        label: 'Create new incident',
        description: 'Report a new incident record',
        keywords: 'new create report add incident',
        Icon: Plus,
        onSelect: () => navigate('/incidents/new', { state: { from: fromPath } }),
      },
      {
        id: 'action:status',
        group: 'Navigate',
        label: 'Open System Status',
        description: 'Live API and database health',
        keywords: 'health status system api database uptime',
        Icon: Activity,
        onSelect: () => navigate('/status'),
      },
      {
        id: 'action:theme',
        group: 'Actions',
        label: isDark ? 'Switch to light theme' : 'Switch to dark theme',
        description: currentThemeDescription(isDark),
        keywords: 'theme dark light appearance toggle',
        Icon: isDark ? Sun : Moon,
        onSelect: () => toggleTheme(),
      },
    ];
  }, [theme, toggleTheme, navigate, fromPath]);

  const filteredActions = useMemo(
    () =>
      actions.filter((action) => matchesQuery(`${action.label} ${action.keywords}`, trimmedQuery)),
    [actions, trimmedQuery]
  );

  const incidents = useMemo(
    () => (searchReady ? (incidentsQuery.data?.incidents ?? []) : []),
    [searchReady, incidentsQuery.data]
  );
  const totalMatches = incidentsQuery.data?.pagination?.totalItems ?? incidents.length;
  const showIncidentSection = trimmedQuery.length > 0;
  const showLoading = showIncidentSection && (searchPending || incidentsQuery.isPending);
  const showIncidentError = showIncidentSection && !searchPending && incidentsQuery.isError;
  const resultsVisible = showIncidentSection && !showLoading && !showIncidentError;

  const items = useMemo(() => {
    const list = filteredActions.map((action) => ({ kind: 'action', ...action }));
    if (resultsVisible) {
      for (const incident of incidents) {
        list.push({
          kind: 'incident',
          id: `incident:${incident.id}`,
          incident,
          onSelect: () =>
            navigate(`/incidents/${incident.id}`, {
              state: { from: fromPath },
            }),
        });
      }
    }
    return list;
  }, [filteredActions, incidents, resultsVisible, navigate, fromPath]);

  const safeActiveIndex = items.length === 0 ? 0 : Math.min(activeIndex, items.length - 1);
  const activeItem = items[safeActiveIndex] ?? null;

  useEffect(() => {
    previousFocusRef.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) {
        return;
      }
      const focusable = Array.from(panelRef.current.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (element) => element.getClientRects().length > 0
      );
      if (focusable.length === 0) {
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = panelRef.current.contains(active);
      if (event.shiftKey && (!inside || active === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || active === last)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      const previous = previousFocusRef.current;
      if (previous && typeof previous.focus === 'function' && previous.isConnected) {
        window.setTimeout(() => {
          if (previous.isConnected) {
            previous.focus();
          }
        }, 0);
      }
    };
  }, [onClose]);

  useEffect(() => {
    if (!activeItem) {
      return undefined;
    }
    const option = document.getElementById(`${listId}-option-${activeItem.id}`);
    option?.scrollIntoView({ block: 'nearest' });
    return undefined;
  }, [activeItem, listId]);

  function runItem(item) {
    if (!item) {
      return;
    }
    onClose();
    item.onSelect();
  }

  function handleInputKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (items.length > 0) {
        setActiveIndex((current) => (Math.min(current, items.length - 1) + 1) % items.length);
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (items.length > 0) {
        setActiveIndex(
          (current) => (Math.min(current, items.length - 1) - 1 + items.length) % items.length
        );
      }
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(Math.max(0, items.length - 1));
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      runItem(activeItem);
    }
  }

  const hasActions = filteredActions.length > 0;
  const showNoIncidents =
    showIncidentSection && !showLoading && !showIncidentError && incidents.length === 0;
  const showNoResults = !hasActions && !showLoading && !showIncidentError && incidents.length === 0;

  const activeOptionId = activeItem ? `${listId}-option-${activeItem.id}` : undefined;

  return createPortal(
    <div className="fixed inset-0 z-[75] flex items-start justify-center px-3 pt-[8vh] sm:pt-[12vh]">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close command palette"
        className="overlay-enter absolute inset-0 cursor-default bg-black/60 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="dialog-enter relative z-10 flex max-h-[min(30rem,78vh)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl"
      >
        <div className="flex shrink-0 items-center gap-2.5 border-b border-border px-4">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeOptionId}
            aria-label="Search actions and incidents"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search incidents or run an action…"
            spellCheck={false}
            autoComplete="off"
            maxLength={100}
            className="h-13 min-w-0 flex-1 bg-transparent py-3.5 text-sm text-foreground outline-none placeholder:text-muted-foreground/75"
          />
          <kbd className="hidden shrink-0 items-center gap-0.5 rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
            <Command className="size-2.5" aria-hidden="true" />K
          </kbd>
        </div>

        <div
          id={listId}
          role="listbox"
          aria-label="Command palette results"
          aria-busy={showLoading}
          className="min-h-0 flex-1 overflow-y-auto p-2"
        >
          {hasActions ? (
            <div role="group" aria-label="Quick actions" className="mb-1">
              <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                Quick actions
              </p>
              {filteredActions.map((action) => {
                const index = items.findIndex((item) => item.id === action.id);
                const isActive = index === safeActiveIndex;
                const { Icon } = action;
                return (
                  <button
                    key={action.id}
                    id={`${listId}-option-${action.id}`}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    role="option"
                    aria-selected={isActive}
                    tabIndex={-1}
                    onMouseMove={() => setActiveIndex(index)}
                    onClick={() => runItem({ ...action, kind: 'action' })}
                    className={cn(
                      'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      isActive ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-8 shrink-0 items-center justify-center rounded-lg border border-border',
                        isActive ? 'bg-background text-primary' : 'bg-surface text-muted-foreground'
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{action.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {action.description}
                      </span>
                    </span>
                    <ArrowRight
                      className={cn(
                        'size-3.5 shrink-0',
                        isActive ? 'text-primary' : 'text-transparent'
                      )}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          ) : null}

          {showIncidentSection ? (
            <div role="group" aria-label="Matching incidents" className="mt-1">
              <div className="flex items-center justify-between gap-2 px-2.5 pt-1.5 pb-1">
                <p className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                  Incidents
                </p>
                {!showLoading && !showIncidentError && incidents.length > 0 ? (
                  <span className="text-[10px] text-muted-foreground tabular-nums">
                    {incidents.length === totalMatches
                      ? `${incidents.length} match${incidents.length === 1 ? '' : 'es'}`
                      : `Top ${incidents.length} of ${totalMatches}`}
                  </span>
                ) : null}
              </div>

              {showLoading ? (
                <div
                  className="flex items-center gap-2.5 px-2.5 py-3 text-sm text-muted-foreground"
                  role="status"
                >
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Searching incidents…
                </div>
              ) : null}

              {showIncidentError ? (
                <p className="px-2.5 py-3 text-sm text-muted-foreground" role="status">
                  Incident search is unavailable right now. Try again in a moment.
                </p>
              ) : null}

              {!showLoading &&
                !showIncidentError &&
                incidents.map((incident) => {
                  const itemId = `incident:${incident.id}`;
                  const index = items.findIndex((item) => item.id === itemId);
                  const isActive = index === safeActiveIndex;
                  return (
                    <button
                      key={incident.id}
                      id={`${listId}-option-${itemId}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      tabIndex={-1}
                      onMouseMove={() => setActiveIndex(index)}
                      onClick={() =>
                        runItem({
                          kind: 'incident',
                          id: itemId,
                          onSelect: () =>
                            navigate(`/incidents/${incident.id}`, { state: { from: fromPath } }),
                        })
                      }
                      className={cn(
                        'flex min-h-11 w-full cursor-pointer items-start gap-3 rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                        isActive ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
                      )}
                    >
                      <span className="mt-0.5 flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="mono-id text-muted-foreground">
                            {incident.incidentNumber}
                          </span>
                          <StatusBadge status={incident.status} />
                          <PriorityBadge priority={incident.priority} />
                        </span>
                        <span className="line-clamp-2 text-sm font-medium break-words">
                          {incident.title}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {incident.affectedService}
                        </span>
                      </span>
                    </button>
                  );
                })}

              {showNoIncidents && !showNoResults ? (
                <p className="px-2.5 py-3 text-sm text-muted-foreground" role="status">
                  No incidents match “{trimmedQuery}”.
                </p>
              ) : null}
            </div>
          ) : null}

          {showNoResults ? (
            <div className="flex flex-col items-center gap-1 px-4 py-8 text-center" role="status">
              <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                <Search className="size-4" aria-hidden="true" />
              </span>
              <p className="mt-1 text-sm font-medium">
                {trimmedQuery ? `No results for “${trimmedQuery}”` : 'No actions match'}
              </p>
              <p className="text-xs text-muted-foreground">
                Try a different word, or clear the search to see quick actions.
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-surface/50 px-4 py-2.5 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-border bg-background px-1 font-mono text-[10px]">
              ↑
            </kbd>
            <kbd className="rounded border border-border bg-background px-1 font-mono text-[10px]">
              ↓
            </kbd>
            to move
            <kbd className="ml-2 rounded border border-border bg-background px-1 font-mono text-[10px]">
              ↵
            </kbd>
            to open
            <kbd className="ml-2 rounded border border-border bg-background px-1 font-mono text-[10px]">
              esc
            </kbd>
            to close
          </span>
          <span>Type to search the incident queue</span>
        </div>
      </div>
    </div>,
    document.body
  );
}

function currentThemeDescription(isDark) {
  return isDark ? 'Use the light workspace theme' : 'Use the dark workspace theme';
}
