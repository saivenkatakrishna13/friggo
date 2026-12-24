import { useEffect, useRef } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft, History, ShieldCheck, UserRound } from 'lucide-react';
import { warmUpApi } from '@/api/health';
import AmbientSpotlight from '@/components/landing/AmbientSpotlight';
import PulseMark from '@/components/common/PulseMark';
import ThemeToggle from '@/components/common/ThemeToggle';
import { usePointerParallax } from '@/hooks/usePointerParallax';

const PANEL_POINTS = [
  {
    Icon: UserRound,
    title: 'Clear ownership',
    text: 'Reporters and owners stay attached to every incident.',
  },
  {
    Icon: History,
    title: 'Readable history',
    text: 'Status, priority and assignment changes stay on one timeline.',
  },
  {
    Icon: ShieldCheck,
    title: 'Protected workspace',
    text: 'Your session stays in this tab and is cleared on sign out.',
  },
];

function AuthPanelIllustration() {
  return (
    <svg
      viewBox="0 0 420 190"
      className="h-auto w-full"
      role="img"
      aria-label="Illustration of an API service and database connected to an incident record"
    >
      <title>IncidentFlow shared incident record illustration</title>

      <g opacity="0.85">
        <path
          className="auth-flow-path"
          d="M88 96h60M272 96h60"
          fill="none"
          stroke="var(--cyan)"
          strokeWidth="1.2"
          opacity="0.3"
        />
        <path
          className="auth-return-path"
          d="M364 138C356 176 64 176 56 138"
          fill="none"
          stroke="var(--cyan)"
          strokeWidth="1"
          strokeDasharray="3 6"
          opacity="0.28"
        />
        <path
          className="auth-diamond"
          d="M138 72 210 52l72 20-72 20z"
          fill="var(--primary)"
          opacity="0.14"
        />
      </g>

      <g className="auth-node auth-node-api">
        <circle
          className="auth-confirm-ring"
          cx="56"
          cy="96"
          r="46"
          fill="none"
          stroke="var(--cyan)"
          strokeWidth="1.2"
        />
        <rect
          x="24"
          y="58"
          width="64"
          height="76"
          rx="14"
          fill="var(--card)"
          stroke="var(--border)"
        />
        <rect x="38" y="74" width="36" height="8" rx="4" fill="var(--primary)" opacity="0.85" />
        <rect
          x="38"
          y="90"
          width="24"
          height="6"
          rx="3"
          fill="var(--muted-foreground)"
          opacity="0.4"
        />
        <circle cx="74" cy="120" r="4" fill="var(--cyan)" className="auth-api-dot" />
      </g>

      <g className="auth-node auth-node-db">
        <rect
          x="332"
          y="58"
          width="64"
          height="76"
          rx="14"
          fill="var(--card)"
          stroke="var(--border)"
        />
        <ellipse
          className="auth-db-glow"
          cx="364"
          cy="82"
          rx="20"
          ry="8"
          fill="var(--cyan)"
          fillOpacity="0"
          stroke="var(--cyan)"
          strokeWidth="1.6"
        />
        <path
          d="M344 82v28c0 4.4 9 8 20 8s20-3.6 20-8V82"
          fill="none"
          stroke="var(--cyan)"
          strokeWidth="1.6"
          opacity="0.8"
        />
        <path
          d="M344 96c0 4.4 9 8 20 8s20-3.6 20-8"
          fill="none"
          stroke="var(--cyan)"
          strokeWidth="1.2"
          opacity="0.5"
        />
        <circle cx="384" cy="120" r="3" fill="var(--cyan)" className="auth-db-dot" />
      </g>

      <g className="auth-record">
        <rect
          className="auth-record-frame"
          x="148"
          y="46"
          width="124"
          height="100"
          rx="16"
          fill="var(--card)"
          stroke="var(--primary)"
          strokeOpacity="0.5"
        />
        <circle cx="170" cy="68" r="8" fill="var(--primary)" opacity="0.9" />
        <rect
          x="184"
          y="63"
          width="64"
          height="9"
          rx="4.5"
          fill="var(--foreground)"
          opacity="0.75"
        />
        <rect
          className="auth-record-line"
          x="162"
          y="86"
          width="96"
          height="7"
          rx="3.5"
          fill="var(--muted)"
        />
        <rect
          className="auth-record-line auth-record-line-2"
          x="162"
          y="99"
          width="72"
          height="7"
          rx="3.5"
          fill="var(--muted)"
        />
        <g className="auth-pill auth-pill-success">
          <rect
            x="162"
            y="118"
            width="38"
            height="14"
            rx="7"
            fill="var(--success)"
            opacity="0.18"
          />
          <rect x="170" y="123" width="22" height="4" rx="2" fill="var(--success)" opacity="0.9" />
        </g>
        <g className="auth-pill auth-pill-warning">
          <rect
            x="206"
            y="118"
            width="38"
            height="14"
            rx="7"
            fill="var(--warning)"
            opacity="0.18"
          />
          <rect x="214" y="123" width="22" height="4" rx="2" fill="var(--warning)" opacity="0.9" />
        </g>
        <circle cx="252" cy="58" r="3.5" fill="var(--cyan)" className="auth-record-dot" />
      </g>

      <g aria-hidden="true">
        <circle className="auth-packet auth-packet-1" cx="0" cy="0" r="3" fill="var(--cyan)" />
        <circle className="auth-packet auth-packet-2" cx="0" cy="0" r="3" fill="var(--primary)" />
        <circle className="auth-packet auth-packet-3" cx="0" cy="0" r="2.6" fill="var(--cyan)" />
      </g>

      <g fill="var(--muted-foreground)" fontSize="9" fontFamily="monospace" opacity="0.8">
        <text x="42" y="152">
          API
        </text>
        <text x="346" y="152">
          DATABASE
        </text>
        <text x="182" y="164">
          INCIDENT RECORD
        </text>
      </g>
    </svg>
  );
}

export default function AuthLayout() {
  const panelRef = useRef(null);
  const illustrationRef = useRef(null);
  usePointerParallax(panelRef, illustrationRef, { max: 4, maxTilt: 1.1 });

  // A free hosted API stops after inactivity. Start it while the visitor types.
  useEffect(() => {
    warmUpApi();
  }, []);

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
      <aside
        ref={panelRef}
        className="relative hidden overflow-hidden border-r border-border bg-surface lg:flex lg:flex-col"
      >
        <div aria-hidden="true" className="hero-glow pointer-events-none absolute inset-0" />
        <div
          aria-hidden="true"
          className="auth-panel-grid pointer-events-none absolute inset-0 opacity-50"
        />
        <AmbientSpotlight targetRef={panelRef} variant="panel" />

        <div className="relative flex min-h-full flex-col p-10 xl:p-12">
          <Link
            to="/"
            className="logo-link inline-flex w-fit items-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <PulseMark className="size-8" />
            <span className="text-base font-semibold tracking-tight">
              Incident<span className="text-primary">Flow</span>
            </span>
          </Link>

          <div className="enter-up my-auto max-w-lg py-10">
            <p className="section-label">Incident workspace</p>
            <h2 className="mt-3 text-3xl leading-tight font-semibold tracking-[-0.03em] xl:text-4xl">
              One shared record from report to resolution.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              Report incidents, assign an owner and follow every status change without losing the
              context your team needs.
            </p>

            <div
              ref={illustrationRef}
              className="parallax-tilt surface-raised mt-8 rounded-2xl border border-border bg-background/60 p-4"
            >
              <AuthPanelIllustration />
              <p className="mt-1 px-1 text-[11px] leading-relaxed text-muted-foreground">
                Illustration of the shared record. The sign-in form connects to the live
                IncidentFlow API.
              </p>
            </div>

            <ul className="mt-7 space-y-3.5">
              {PANEL_POINTS.map(({ Icon, title, text }) => (
                <li key={title} className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary">
                    <Icon className="size-3.5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-foreground">{title}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                      {text}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p className="relative text-xs text-muted-foreground">
            IncidentFlow · Incident reporting and resolution
          </p>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            to="/"
            className="logo-link flex items-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:hidden"
            aria-label="IncidentFlow home"
          >
            <PulseMark className="size-8" />
            <span className="text-base font-semibold tracking-tight">
              Incident<span className="text-primary">Flow</span>
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <Link
              to="/status"
              className="nav-link relative hidden rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:inline-flex"
            >
              System status
            </Link>
            <ThemeToggle />
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
          <div className="enter-up w-full max-w-md">
            <Outlet />
          </div>
        </main>

        <footer className="shrink-0 border-t border-border">
          <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:px-6">
            <span>IncidentFlow · Incident reporting and resolution</span>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-md hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back to home
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
