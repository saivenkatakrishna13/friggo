import ApiIndicator from '@/components/common/ApiIndicator';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ChevronDown,
  ChevronRight,
  Command,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '@/auth/useAuth';
import CommandPalette from '@/components/common/CommandPalette';
import PulseMark from '@/components/common/PulseMark';
import ThemeToggle from '@/components/common/ThemeToggle';
import UserAvatar from '@/components/common/UserAvatar';
import { Button } from '@/components/ui/button';
import { isCommandPaletteShortcut } from '@/lib/motion';
import { USER_ROLE_LABELS } from '@/utils/constants';
import { cn } from '@/lib/utils';

const SIDEBAR_STORAGE_KEY = 'incidentflow.sidebar.collapsed';

const NAV_GROUPS = [
  {
    label: 'Operations',
    items: [
      { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard, end: true },
      { to: '/incidents', label: 'Incidents', Icon: ListChecks, end: false },
    ],
  },
  {
    label: 'Platform',
    items: [{ to: '/status', label: 'System status', Icon: Activity, end: true }],
  },
];

function readCollapsedState() {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function detectShortcutLabel() {
  if (typeof navigator === 'undefined') {
    return 'Ctrl K';
  }
  const platform = `${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`;
  return /mac|iphone|ipad|ipod/i.test(platform) ? '⌘K' : 'Ctrl K';
}

function getPageContext(pathname) {
  if (pathname === '/dashboard') {
    return { title: 'Dashboard', trail: ['Workspace'] };
  }
  if (pathname === '/incidents') {
    return { title: 'Incidents', trail: ['Workspace'] };
  }
  if (pathname === '/incidents/new') {
    return { title: 'New incident', trail: ['Incidents'] };
  }
  if (pathname.startsWith('/incidents/')) {
    return { title: 'Incident details', trail: ['Incidents'] };
  }
  if (pathname === '/status') {
    return { title: 'System status', trail: ['Workspace'] };
  }
  return { title: 'Workspace', trail: [] };
}

function Wordmark({ compact = false }) {
  return (
    <span className="flex items-center gap-2.5">
      <PulseMark className="size-8" />
      <span
        className={cn(
          'text-base font-semibold tracking-tight whitespace-nowrap',
          compact && 'sr-only'
        )}
      >
        Incident<span className="text-primary">Flow</span>
      </span>
    </span>
  );
}

function navigationClass({ isActive }, collapsed = false) {
  return cn(
    'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-[background-color,color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
    collapsed && 'justify-center px-2',
    isActive
      ? 'bg-accent text-foreground shadow-[inset_0_0_0_1px_var(--border)]'
      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
  );
}

function SidebarLink({ to, label, Icon, end, collapsed, onNavigate }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      aria-label={collapsed ? label : undefined}
      className={(state) => navigationClass(state, collapsed)}
    >
      {({ isActive }) => (
        <>
          <span
            aria-hidden="true"
            className="nav-active-indicator"
            data-active={isActive ? 'true' : 'false'}
          />
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          <span className="flex min-w-0 flex-col">
            <span className={collapsed ? 'sr-only' : 'truncate'}>{label}</span>
            {to === '/status' && (
              <span className={collapsed ? 'absolute right-1 top-1 flex' : 'flex'}>
                <ApiIndicator compact={collapsed} />
              </span>
            )}
          </span>
          {collapsed ? (
            <span className="sidebar-tooltip" aria-hidden="true">
              {label}
            </span>
          ) : null}
        </>
      )}
    </NavLink>
  );
}

export default function WorkspaceLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(readCollapsedState);
  const [mobileOpenKey, setMobileOpenKey] = useState(null);
  const [userMenuOpenKey, setUserMenuOpenKey] = useState(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutLabel] = useState(detectShortcutLabel);
  const userMenuRef = useRef(null);
  const mobileOpenRef = useRef(null);
  const mobileCloseRef = useRef(null);
  const mobileDialogRef = useRef(null);
  const mobileOpen = mobileOpenKey === location.key;
  const userMenuOpen = userMenuOpenKey === location.key;

  const currentPath = `${location.pathname}${location.search}`;
  const newIncidentFrom = location.pathname === '/incidents/new' ? '/incidents' : currentPath;
  const pageContext = getPageContext(location.pathname);
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  useEffect(() => {
    function handleShortcut(event) {
      if (!isCommandPaletteShortcut(event)) {
        return;
      }
      if (
        !paletteOpen &&
        (document.querySelector('[aria-modal="true"]') ||
          event.target?.isContentEditable ||
          event.target?.matches?.('input, textarea, select'))
      ) {
        return;
      }
      event.preventDefault();
      setUserMenuOpenKey(null);
      setPaletteOpen(!paletteOpen);
    }
    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, [paletteOpen]);

  useEffect(() => {
    if (!userMenuOpen) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setUserMenuOpenKey(null);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setUserMenuOpenKey(null);
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen]);

  useEffect(() => {
    if (!mobileOpen) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    const trigger = mobileOpenRef.current;
    document.body.style.overflow = 'hidden';
    mobileCloseRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileOpenKey(null);
        return;
      }

      if (event.key !== 'Tab' || !mobileDialogRef.current) {
        return;
      }

      const focusable = Array.from(
        mobileDialogRef.current.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.getClientRects().length > 0);

      if (focusable.length === 0) {
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = mobileDialogRef.current.contains(active);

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
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      if (trigger?.isConnected) {
        trigger.focus();
      }
    };
  }, [mobileOpen]);

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Keep the visual state for this tab when storage is unavailable.
      }
      return next;
    });
  }

  function handleLogout() {
    setUserMenuOpenKey(null);
    setMobileOpenKey(null);
    logout();
    navigate('/login', { replace: true });
  }

  const roleLabel = USER_ROLE_LABELS[user?.role] ?? user?.role ?? 'Member';

  return (
    <div className="flex min-h-screen bg-background">
      <aside
        className={cn(
          'relative z-20 hidden shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 md:flex',
          collapsed ? 'w-[72px]' : 'w-60'
        )}
        aria-label="Workspace sidebar"
      >
        <div
          className={cn(
            'flex h-14 items-center border-b border-border px-3',
            collapsed ? 'justify-center' : 'justify-between gap-2'
          )}
        >
          <Link
            to="/dashboard"
            className="rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label="IncidentFlow dashboard"
          >
            <Wordmark compact={collapsed} />
          </Link>
        </div>

        <div className="flex flex-1 flex-col gap-5 p-3">
          <Button
            asChild
            size="sm"
            className={cn(
              'w-full shadow-[0_6px_18px_color-mix(in_srgb,var(--primary)_28%,transparent)]',
              collapsed ? 'px-2' : 'justify-start'
            )}
          >
            <Link
              to="/incidents/new"
              state={{ from: newIncidentFrom }}
              aria-label={collapsed ? 'New incident' : undefined}
              className="group relative"
            >
              <Plus aria-hidden="true" />
              <span className={collapsed ? 'sr-only' : undefined}>New incident</span>
              {collapsed ? (
                <span className="sidebar-tooltip" aria-hidden="true">
                  New incident
                </span>
              ) : null}
            </Link>
          </Button>

          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="flex flex-col gap-1">
              {collapsed ? (
                <span className="mx-auto mb-1 h-px w-6 bg-border" aria-hidden="true" />
              ) : (
                <p className="px-3 pb-1 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground/80 uppercase">
                  {group.label}
                </p>
              )}
              <nav aria-label={`${group.label} navigation`} className="flex flex-col gap-1">
                {group.items.map((item) => (
                  <SidebarLink key={item.to} {...item} collapsed={collapsed} />
                ))}
              </nav>
            </div>
          ))}
        </div>

        <div className="border-t border-border p-3">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'group relative flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              collapsed && 'justify-center px-2'
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4" aria-hidden="true" />
            )}
            <span className={collapsed ? 'sr-only' : undefined}>
              {collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            </span>
            {collapsed ? (
              <span className="sidebar-tooltip" aria-hidden="true">
                Expand sidebar
              </span>
            ) : null}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              ref={mobileOpenRef}
              type="button"
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              aria-controls="workspace-mobile-nav"
              onClick={() => setMobileOpenKey(location.key)}
            >
              <Menu aria-hidden="true" />
            </Button>
            <Link
              to="/dashboard"
              className="hidden rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:inline-flex md:hidden"
              aria-label="IncidentFlow dashboard"
            >
              <span className="text-sm font-semibold tracking-tight">
                Incident<span className="text-primary">Flow</span>
              </span>
            </Link>
            <div className="hidden min-w-0 items-center gap-1.5 md:flex">
              {pageContext.trail.map((part) => (
                <span key={part} className="hidden items-center gap-1.5 lg:flex">
                  <span className="text-xs text-muted-foreground">{part}</span>
                  <ChevronRight className="size-3 text-muted-foreground/60" aria-hidden="true" />
                </span>
              ))}
              <span className="truncate text-sm font-semibold tracking-tight text-foreground">
                {pageContext.title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              aria-keyshortcuts="Meta+K Control+K"
              className="hidden min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface/70 px-2.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:inline-flex"
            >
              <Search className="size-3.5" aria-hidden="true" />
              <span>Search…</span>
              <kbd className="ml-1 inline-flex items-center gap-0.5 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {shortcutLabel}
              </kbd>
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="sm:hidden"
              aria-label="Open command palette"
              aria-keyshortcuts="Meta+K Control+K"
              onClick={() => setPaletteOpen(true)}
            >
              <Search aria-hidden="true" />
            </Button>
            <Button asChild size="sm" variant="outline" className="px-2.5 sm:px-3 md:hidden">
              <Link to="/incidents/new" state={{ from: newIncidentFrom }}>
                <Plus aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">New incident</span>
              </Link>
            </Button>
            <ThemeToggle />
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                aria-label="Current user menu"
                onClick={() => setUserMenuOpenKey(userMenuOpen ? null : location.key)}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-transparent p-1 pr-1.5 transition-colors hover:border-border hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-0"
              >
                <UserAvatar name={user?.name} size="sm" tone="primary" />
                <span className="hidden max-w-28 truncate text-sm font-medium lg:inline">
                  {user?.name ?? 'Account'}
                </span>
                <ChevronDown
                  className={cn(
                    'hidden size-3.5 text-muted-foreground transition-transform duration-200 sm:block',
                    userMenuOpen && 'rotate-180'
                  )}
                  aria-hidden="true"
                />
              </button>

              {userMenuOpen ? (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="menu-enter surface-overlay absolute top-full right-0 z-50 mt-2 w-64 rounded-xl border border-border bg-popover p-2"
                >
                  <div className="flex items-start gap-2.5 border-b border-border px-2.5 py-2">
                    <UserAvatar name={user?.name} size="md" tone="primary" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{user?.name ?? 'Account'}</p>
                      {user?.email ? (
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {user.email}
                        </p>
                      ) : null}
                      <p className="mt-1.5 inline-flex rounded-md border border-border bg-secondary/60 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-secondary-foreground uppercase">
                        {roleLabel}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="mt-1.5 flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <LogOut className="size-4 text-muted-foreground" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 sm:py-6">
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
        </main>
      </div>

      {mobileOpen ? (
        <div
          ref={mobileDialogRef}
          id="workspace-mobile-nav"
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <button
            type="button"
            className="overlay-enter absolute inset-0 cursor-pointer bg-black/60"
            aria-label="Close navigation"
            onClick={() => setMobileOpenKey(null)}
          />
          <aside className="drawer-enter relative flex h-full w-[min(18rem,85vw)] flex-col border-r border-border bg-surface shadow-xl">
            <div className="flex h-14 items-center justify-between gap-2 border-b border-border px-4">
              <Link
                to="/dashboard"
                onClick={() => setMobileOpenKey(null)}
                className="rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <Wordmark />
              </Link>
              <button
                ref={mobileCloseRef}
                type="button"
                onClick={() => setMobileOpenKey(null)}
                aria-label="Close navigation"
                className="flex size-11 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-10"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
              <Button asChild size="sm" className="h-11 w-full justify-start">
                <Link
                  to="/incidents/new"
                  state={{ from: newIncidentFrom }}
                  onClick={() => setMobileOpenKey(null)}
                >
                  <Plus aria-hidden="true" />
                  New incident
                </Link>
              </Button>
              {NAV_GROUPS.map((group) => (
                <div key={group.label} className="flex flex-col gap-1">
                  <p className="px-3 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground/80 uppercase">
                    {group.label}
                  </p>
                  <nav aria-label={`Mobile ${group.label}`} className="flex flex-col gap-1">
                    {group.items.map(({ to, label, Icon, end }) => (
                      <NavLink
                        key={to}
                        to={to}
                        end={end}
                        onClick={() => setMobileOpenKey(null)}
                        className={(state) => cn(navigationClass(state), 'min-h-11')}
                      >
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        <span className="flex flex-col">
                          {label}
                          {to === '/status' && <ApiIndicator mirror />}
                        </span>
                      </NavLink>
                    ))}
                  </nav>
                </div>
              ))}

              <div className="mt-auto space-y-3 border-t border-border pt-4">
                <div className="flex items-center gap-2.5">
                  <UserAvatar name={user?.name} size="md" tone="primary" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{user?.name ?? 'Account'}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {user?.email ?? roleLabel}
                    </p>
                  </div>
                </div>
                <ThemeToggle showLabel className="w-full justify-start" />
                <Button type="button" variant="outline" className="w-full" onClick={handleLogout}>
                  <LogOut aria-hidden="true" />
                  Sign out
                </Button>
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      <CommandPalette open={paletteOpen} onClose={closePalette} />

      <p className="sr-only" aria-live="polite">
        {paletteOpen ? 'Command palette open' : ''}
      </p>
    </div>
  );
}
