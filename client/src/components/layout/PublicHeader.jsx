import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import PulseMark from '@/components/common/PulseMark';
import ThemeToggle from '@/components/common/ThemeToggle';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/auth/useAuth';

const NAV_SECTIONS = [
  { id: 'platform', label: 'Platform' },
  { id: 'workflow', label: 'Workflow' },
];

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function PublicHeader() {
  const { status } = useAuth();
  const [menuOpenKey, setMenuOpenKey] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  const menuOpen = menuOpenKey === location.key;
  const menuId = useId();
  const panelRef = useRef(null);
  const triggerRef = useRef(null);

  const closeMenu = useCallback(() => {
    setMenuOpenKey(null);
    if (triggerRef.current?.isConnected) {
      triggerRef.current.focus();
    }
  }, []);

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    const panel = panelRef.current;
    const focusables = panel
      ? Array.from(panel.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
          (element) => element.getClientRects().length > 0
        )
      : [];
    focusables[0]?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu();
      }
    }

    function handlePointerDown(event) {
      const target = event.target;
      if (panel?.contains(target) || triggerRef.current?.contains(target)) {
        return;
      }
      setMenuOpenKey(null);
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [menuOpen, closeMenu]);

  function handleSectionClick(event, id) {
    event.preventDefault();
    setMenuOpenKey(null);

    if (location.pathname !== '/') {
      navigate(`/#${id}`);
      return;
    }

    const section = document.getElementById(id);
    if (!section) {
      return;
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  const isAuthenticated = status === 'authenticated';
  const isChecking = status === 'checking';

  const authActions = (
    <>
      {isChecking ? (
        <span className="text-xs text-muted-foreground" role="status">
          Checking session…
        </span>
      ) : null}
      {isAuthenticated ? (
        <Button asChild size="sm">
          <Link to="/dashboard">
            Open dashboard
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </Button>
      ) : null}
      {!isAuthenticated && !isChecking ? (
        <>
          <Link
            to="/login"
            className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Sign in
          </Link>
          <Button asChild size="sm">
            <Link to="/register">Get started</Link>
          </Button>
        </>
      ) : null}
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="relative mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          aria-label="IncidentFlow home"
        >
          <PulseMark className="size-8" />
          <span className="text-base font-semibold tracking-tight">
            Incident<span className="text-primary">Flow</span>
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {NAV_SECTIONS.map((section) => (
            <a
              key={section.id}
              href={`/#${section.id}`}
              onClick={(event) => handleSectionClick(event, section.id)}
              className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {section.label}
            </a>
          ))}
          <Link
            to="/status"
            className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            System status
          </Link>
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <ThemeToggle />
          {authActions}
        </div>

        <div className="flex items-center gap-1 md:hidden">
          <ThemeToggle />
          <Button
            ref={triggerRef}
            type="button"
            variant="ghost"
            size="icon"
            className="size-11"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpenKey(menuOpen ? null : location.key)}
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </Button>
        </div>

        {menuOpen ? (
          <div
            ref={panelRef}
            id={menuId}
            className="menu-enter absolute inset-x-0 top-full border-b border-border bg-background px-4 py-4 shadow-lg md:hidden"
          >
            <nav aria-label="Mobile primary" className="flex flex-col gap-1">
              {NAV_SECTIONS.map((section) => (
                <a
                  key={section.id}
                  href={`/#${section.id}`}
                  onClick={(event) => handleSectionClick(event, section.id)}
                  className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {section.label}
                </a>
              ))}
              <Link
                to="/status"
                onClick={() => setMenuOpenKey(null)}
                className="flex min-h-11 items-center rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                System status
              </Link>
            </nav>
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
              {authActions}
            </div>
          </div>
        ) : null}
      </div>
    </header>
  );
}
