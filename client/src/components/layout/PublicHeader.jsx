import ApiIndicator from '@/components/common/ApiIndicator';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import PulseMark from '@/components/common/PulseMark';
import Magnetic from '@/components/common/Magnetic';
import ThemeToggle from '@/components/common/ThemeToggle';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/auth/useAuth';
import { cn } from '@/lib/utils';

const NAV_SECTIONS = [
  { id: 'platform', label: 'Platform' },
  { id: 'workflow', label: 'Workflow' },
];

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function PublicHeader() {
  const { status } = useAuth();
  const [menuOpenKey, setMenuOpenKey] = useState(null);
  const [scrolled, setScrolled] = useState(
    () => typeof window !== 'undefined' && window.scrollY > 8
  );
  const [activeSection, setActiveSection] = useState(null);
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
    let frame = null;
    function update() {
      frame = null;
      const nextScrolled = window.scrollY > 8;
      setScrolled((current) => (current === nextScrolled ? current : nextScrolled));

      if (location.pathname !== '/') {
        return;
      }
      let nextActive = null;
      for (const section of NAV_SECTIONS) {
        const element = document.getElementById(section.id);
        if (!element) {
          continue;
        }
        const rect = element.getBoundingClientRect();
        if (rect.top <= 140 && rect.bottom > 140) {
          nextActive = section.id;
          break;
        }
      }
      setActiveSection((current) => (current === nextActive ? current : nextActive));
    }

    function handleScroll() {
      if (frame === null) {
        frame = window.requestAnimationFrame(update);
      }
    }

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
      }
    };
  }, [location.pathname]);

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
  const isStatusActive = location.pathname === '/status';

  function sectionActive(id) {
    return location.pathname === '/' && activeSection === id;
  }

  const authActions = (
    <>
      {isChecking ? (
        <span className="text-xs text-muted-foreground" role="status">
          Checking session…
        </span>
      ) : null}
      {isAuthenticated ? (
        <Magnetic reflection>
          <Button asChild size="sm">
            <Link to="/dashboard">
              Open dashboard
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </Button>
        </Magnetic>
      ) : null}
      {!isAuthenticated && !isChecking ? (
        <>
          <Magnetic>
            <Link
              to="/login"
              className="nav-link relative rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Sign in
            </Link>
          </Magnetic>
          <Magnetic reflection>
            <Button asChild size="sm">
              <Link to="/register">Get started</Link>
            </Button>
          </Magnetic>
        </>
      ) : null}
    </>
  );

  return (
    <header
      data-scrolled={scrolled ? 'true' : 'false'}
      className={cn(
        'public-header sticky top-0 z-40 border-b border-border backdrop-blur-md transition-[background-color,border-color,box-shadow] duration-300',
        scrolled
          ? 'bg-background/80 shadow-[var(--elevation-1)] backdrop-blur-xl'
          : 'bg-background/60'
      )}
    >
      <div className="relative mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          to="/"
          className="logo-link flex items-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
              data-active={sectionActive(section.id) ? 'true' : undefined}
              className="nav-link relative rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {section.label}
            </a>
          ))}
          <Link
            to="/status"
            data-active={isStatusActive ? 'true' : undefined}
            className="nav-link relative rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="inline-flex flex-col items-start align-middle">
              <span>System status</span>
              <ApiIndicator />
            </span>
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
                  data-active={sectionActive(section.id) ? 'true' : undefined}
                  className="public-mobile-link flex min-h-11 items-center rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {section.label}
                </a>
              ))}
              <Link
                to="/status"
                onClick={() => setMenuOpenKey(null)}
                data-active={isStatusActive ? 'true' : undefined}
                className="public-mobile-link flex min-h-11 items-center rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                System status{' '}
                <span className="ml-auto">
                  <ApiIndicator mirror />
                </span>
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
