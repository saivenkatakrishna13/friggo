import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleDot,
  Eye,
  FileText,
  History,
  Info,
  Layers,
  Search,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import ServiceNetworkIllustration from '@/components/landing/ServiceNetworkIllustration';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/auth/useAuth';
import { staggerDelay } from '@/lib/motion';

const WORKFLOW_STAGES = [
  {
    id: 'reported',
    label: 'Reported',
    Icon: CircleDot,
    summary: 'The incident record starts with a clear report.',
    description:
      'A responder records what broke, which service is affected and how urgent it is. The shared incident record starts immediately with the reporter and optional owner fields.',
    highlights: [
      'Title, description, category and affected service',
      'Priority from P1 to P4',
      'Optional assignment to an active engineer',
    ],
  },
  {
    id: 'investigating',
    label: 'Investigating',
    Icon: Search,
    summary: 'Engineers work from one shared record.',
    description:
      'The whole team works from the full description, the owner and the timeline. The record updates as the investigation moves forward.',
    highlights: [
      'One place for status and ownership context',
      'Searchable incident queue for the whole team',
      'Readable activity trail with timestamps',
    ],
  },
  {
    id: 'monitoring',
    label: 'Monitoring',
    Icon: Eye,
    summary: 'Recovery is confirmed before resolution.',
    description:
      'When a fix is in place, the incident moves to Monitoring while the team confirms recovery. The team sets this status by hand, so nothing is assumed.',
    highlights: [
      'Manual status workflow owned by the team',
      'Clear distinction between open and resolved work',
      'Dashboard trend separates created and resolved counts',
    ],
  },
  {
    id: 'resolved',
    label: 'Resolved',
    Icon: Check,
    summary: 'Resolution notes and history stay attached.',
    description:
      'Resolution notes, the resolver and the closing time stay with the incident. The timeline keeps the full path from report to resolution.',
    highlights: [
      'Resolution details on the incident page',
      'Activity timeline preserved for review',
      'Resolved incidents remain searchable and filterable',
    ],
  },
];

const PRODUCT_FEATURES = [
  {
    Icon: Search,
    title: 'One searchable queue',
    description:
      'Server-side search, filters, UTC date ranges and sorting keep the incident list focused on the work that matters now.',
    points: [
      'Search across titles and services',
      'Filter by status, priority and owner',
      'URL-backed filters you can share',
    ],
    illustration: 'queue',
  },
  {
    Icon: UserRound,
    title: 'Clear ownership',
    description:
      'Every incident records who reported it and who owns it. Filter by me or find active work that has no owner yet.',
    points: [
      'Reporter and assignee on every record',
      'Claim open work in one step',
      'Duplicate names stay distinct',
    ],
    illustration: 'ownership',
  },
  {
    Icon: History,
    title: 'A timeline that stays readable',
    description:
      'Status, priority and ownership changes appear as plain entries with the actor and time, linked to the incident record.',
    points: [
      'Connected activity trail',
      'Comments with timestamps',
      'Resolution and reopening history',
    ],
    illustration: 'timeline',
  },
];

function isRecoveryStage(stage) {
  return stage === 'monitoring' || stage === 'resolved';
}

function FeatureIllustration({ kind }) {
  if (kind === 'queue') {
    return (
      <svg viewBox="0 0 220 96" className="h-auto w-full" aria-hidden="true" focusable="false">
        <rect
          x="8"
          y="8"
          width="204"
          height="80"
          rx="12"
          fill="var(--surface-2)"
          stroke="var(--border)"
        />
        <rect
          x="20"
          y="20"
          width="180"
          height="16"
          rx="8"
          fill="var(--background)"
          stroke="var(--border)"
        />
        <circle cx="31" cy="28" r="3.2" fill="none" stroke="var(--primary)" strokeWidth="1.6" />
        <path
          d="M33.5 30.5 36 33"
          stroke="var(--primary)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <rect
          x="42"
          y="25.5"
          width="76"
          height="5"
          rx="2.5"
          fill="var(--muted-foreground)"
          opacity="0.4"
        />
        {[0, 1, 2].map((row) => (
          <g key={row} transform={`translate(20 ${44 + row * 13})`}>
            <rect width="26" height="7" rx="3.5" fill="var(--primary)" opacity={0.78 - row * 0.2} />
            <rect x="34" width={row === 1 ? 96 : 124} height="7" rx="3.5" fill="var(--muted)" />
            <rect
              x="170"
              width="30"
              height="7"
              rx="3.5"
              fill="var(--cyan)"
              opacity={0.35 + row * 0.15}
            />
          </g>
        ))}
      </svg>
    );
  }
  if (kind === 'ownership') {
    return (
      <svg viewBox="0 0 220 96" className="h-auto w-full" aria-hidden="true" focusable="false">
        <rect
          x="8"
          y="8"
          width="204"
          height="80"
          rx="12"
          fill="var(--surface-2)"
          stroke="var(--border)"
        />
        <path
          d="M42 48h30M148 48h30"
          stroke="var(--primary)"
          strokeWidth="1.4"
          opacity="0.45"
          className="process-path"
        />
        <circle cx="42" cy="48" r="14" fill="var(--background)" stroke="var(--border)" />
        <circle cx="42" cy="43" r="4.2" fill="var(--muted-foreground)" opacity="0.7" />
        <path d="M34 57c1.6-4 4.4-6 8-6s6.4 2 8 6" fill="var(--muted-foreground)" opacity="0.55" />
        <circle cx="110" cy="48" r="20" fill="var(--primary)" />
        <circle cx="110" cy="43" r="5.5" fill="var(--primary-foreground)" />
        <path d="M99 60c2-5 6-7.5 11-7.5s9 2.5 11 7.5" fill="var(--primary-foreground)" />
        <circle cx="178" cy="48" r="14" fill="var(--background)" stroke="var(--border)" />
        <circle cx="178" cy="43" r="4.2" fill="var(--muted-foreground)" opacity="0.7" />
        <path d="M170 57c1.6-4 4.4-6 8-6s6.4 2 8 6" fill="var(--muted-foreground)" opacity="0.55" />
        <circle cx="194" cy="24" r="3.2" fill="var(--cyan)" opacity="0.85" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 220 96" className="h-auto w-full" aria-hidden="true" focusable="false">
      <rect
        x="8"
        y="8"
        width="204"
        height="80"
        rx="12"
        fill="var(--surface-2)"
        stroke="var(--border)"
      />
      <path d="M34 20v56" stroke="var(--border)" strokeWidth="2" strokeLinecap="round" />
      {[0, 1, 2, 3].map((row) => (
        <g key={row} transform={`translate(0 ${row * 16})`}>
          <circle
            cx="34"
            cy="24"
            r="5"
            fill={row === 0 ? 'var(--primary)' : row === 1 ? 'var(--cyan)' : 'var(--border)'}
          />
          <rect
            x="48"
            y="20"
            width={row === 2 ? 84 : 112}
            height="7"
            rx="3.5"
            fill="var(--muted)"
          />
          <rect
            x="48"
            y="30"
            width={row === 1 ? 52 : 36}
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.32"
          />
        </g>
      ))}
    </svg>
  );
}

export default function LandingPage() {
  const { status } = useAuth();
  const [stage, setStage] = useState('reported');
  const location = useLocation();

  useEffect(() => {
    document.title = 'IncidentFlow | Resolve incidents. Restore confidence.';
  }, []);

  useEffect(() => {
    const targetId = location.hash?.replace('#', '');
    if (!targetId) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      const target = document.getElementById(targetId);
      if (!target) {
        return;
      }
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }, 60);

    return () => window.clearTimeout(timer);
  }, [location.hash]);

  const activeStage = WORKFLOW_STAGES.find((item) => item.id === stage) ?? WORKFLOW_STAGES[0];
  const activeStageIndex = WORKFLOW_STAGES.findIndex((item) => item.id === stage);
  const isAuthenticated = status === 'authenticated';
  const recovery = isRecoveryStage(stage);

  function exploreWorkflow() {
    const section = document.getElementById('workflow');
    if (!section) {
      return;
    }
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  return (
    <div>
      <section className="relative overflow-hidden border-b border-border">
        <div aria-hidden="true" className="hero-glow pointer-events-none absolute inset-0" />
        <div
          aria-hidden="true"
          className="ambient-grid pointer-events-none absolute inset-0 opacity-60"
        />
        <div className="relative mx-auto grid w-full max-w-6xl gap-10 px-4 pt-14 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)] lg:items-center lg:gap-14 lg:pt-20 lg:pb-20">
          <div>
            <div
              className="enter-fade inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted-foreground shadow-[var(--elevation-1)]"
              style={{ animationDelay: '40ms' }}
            >
              <span
                className="status-dot"
                data-live="true"
                style={{ '--dot-color': 'var(--cyan)' }}
              />
              Incident management workspace for engineering teams
            </div>

            <h1
              className="enter-up mt-5 text-4xl font-semibold tracking-[-0.035em] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.04]"
              style={{ animationDelay: '90ms' }}
            >
              Resolve incidents.
              <br />
              <span className="bg-gradient-to-r from-primary to-[var(--cyan)] bg-clip-text text-transparent">
                Restore confidence.
              </span>
            </h1>

            <p
              className="enter-up mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg"
              style={{ animationDelay: '150ms' }}
            >
              Bring incident reporting, ownership and resolution into one workspace built for
              engineering teams.
            </p>

            <div
              className="enter-up mt-7 flex flex-wrap items-center gap-3"
              style={{ animationDelay: '210ms' }}
            >
              {isAuthenticated ? (
                <Button asChild size="lg">
                  <Link to="/dashboard">
                    Open dashboard
                    <ArrowUpRight aria-hidden="true" />
                  </Link>
                </Button>
              ) : (
                <Button asChild size="lg">
                  <Link to="/register">
                    Get started
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
              )}
              <Button type="button" size="lg" variant="outline" onClick={exploreWorkflow}>
                Explore platform
              </Button>
            </div>

            <ul
              className="enter-up mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground"
              style={{ animationDelay: '270ms' }}
            >
              <li className="inline-flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                Protected team workspace
              </li>
              <li className="inline-flex items-center gap-2">
                <FileText className="size-4 text-primary" aria-hidden="true" />
                Shared incident record from report to resolution
              </li>
            </ul>
          </div>

          <div
            className="enter-scale surface-overlay relative rounded-2xl border border-border bg-surface/90 p-3 sm:p-4"
            style={{ animationDelay: '180ms' }}
          >
            <div className="flex items-center justify-between gap-3 px-1 pb-2">
              <div>
                <p className="text-sm font-semibold">Service network</p>
                <p className="text-xs text-muted-foreground">Interactive workflow stage preview</p>
              </div>
              <span className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                Workflow preview
              </span>
            </div>

            <div className="relative h-[280px] w-full overflow-hidden rounded-lg border border-border/70 bg-surface-2 sm:h-[340px]">
              <ServiceNetworkIllustration stage={stage} />
              <div className="pointer-events-none absolute right-2.5 bottom-2.5 flex items-center gap-1.5 rounded-md border border-border bg-background/80 px-2 py-1 text-[10px] text-muted-foreground backdrop-blur-sm">
                <span
                  className="status-dot"
                  data-live="true"
                  style={{
                    '--dot-color': recovery
                      ? 'var(--network-incident-green)'
                      : 'var(--network-incident-amber)',
                  }}
                />
                {activeStage.label}
              </div>
            </div>

            <div
              className="mt-3 grid grid-cols-2 gap-1.5"
              role="group"
              aria-label="Preview workflow stage"
            >
              {WORKFLOW_STAGES.map((item) => {
                const selected = item.id === stage;
                const Icon = item.Icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setStage(item.id)}
                    className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-[background-color,border-color,color,transform] duration-200 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                      selected
                        ? 'border-primary/60 bg-accent text-foreground shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--primary)_25%,transparent)]'
                        : 'border-border bg-background text-muted-foreground hover:border-muted-foreground/40 hover:text-foreground'
                    }`}
                  >
                    <Icon
                      className={`size-3.5 transition-colors ${selected ? 'text-primary' : ''}`}
                      aria-hidden="true"
                    />
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 rounded-lg border border-border bg-background p-3">
              <p className="text-xs font-medium text-foreground">
                {activeStage.label}
                <span className="ml-2 font-normal text-muted-foreground">
                  {recovery ? 'Recovery in progress' : 'Incident open'}
                </span>
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {activeStage.description}
              </p>
            </div>

            <p className="mt-3 flex items-start gap-2 px-1 text-[11px] leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Select a stage to preview how your team updates an incident. The visual is an
                illustration, not live monitoring data.
              </span>
            </p>
          </div>
        </div>
      </section>

      <section id="workflow" className="scroll-mt-20 border-b border-border bg-surface/35 py-16">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="enter-up max-w-2xl">
            <p className="section-label">Workflow</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              A clear path from report to resolution
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Select a stage to see what the team records at each step. Every change is made by the
              team and saved to the incident record.
            </p>
          </div>

          <div className="mt-7 hidden items-center gap-2 sm:flex" aria-hidden="true">
            {WORKFLOW_STAGES.map((item, index) => {
              const reached = index <= activeStageIndex;
              return (
                <div key={item.id} className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                      reached ? 'bg-primary' : 'bg-border'
                    }`}
                  />
                  <span className="font-mono text-[10px] tracking-wide text-muted-foreground">
                    0{index + 1}
                  </span>
                </div>
              );
            })}
          </div>

          <div
            className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
            role="group"
            aria-label="Workflow stages"
          >
            {WORKFLOW_STAGES.map((item, index) => {
              const selected = item.id === stage;
              const Icon = item.Icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setStage(item.id)}
                  className={`enter-up flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-4 text-left transition-[border-color,background-color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                    selected
                      ? 'border-primary/60 bg-card shadow-[var(--elevation-1)]'
                      : 'border-border bg-background/60 hover:border-muted-foreground/40 hover:bg-card'
                  }`}
                  style={{ animationDelay: `${staggerDelay(index)}ms` }}
                >
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                      selected
                        ? 'border-primary/40 bg-accent text-primary'
                        : 'border-border bg-surface text-muted-foreground'
                    }`}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        0{index + 1}
                      </span>
                      {item.label}
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                      {item.summary}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="surface-raised mt-4 rounded-xl border border-border bg-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">Selected stage: {activeStage.label}</span>
              <span className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground">
                {recovery ? 'Recovery' : 'Open'}
              </span>
            </div>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {activeStage.description}
            </p>
            <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
              {activeStage.highlights.map((highlight) => (
                <li key={highlight} className="flex items-start gap-2 text-secondary-foreground">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>{highlight}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section id="platform" className="scroll-mt-20 border-b border-border py-16">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="enter-up max-w-2xl">
            <p className="section-label">Inside the workspace</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Built around the shared incident record
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
              IncidentFlow keeps the queue, dashboard and timeline connected to the same source of
              truth.
            </p>
          </div>

          <div className="mt-7 grid gap-4 md:grid-cols-3">
            {PRODUCT_FEATURES.map(({ Icon, title, description, points, illustration }, index) => (
              <div
                key={title}
                className="hover-lift enter-up flex flex-col rounded-xl border border-border bg-card p-5"
                style={{ animationDelay: `${staggerDelay(index, 60)}ms` }}
              >
                <div className="overflow-hidden rounded-lg border border-border/70 bg-background/60">
                  <FeatureIllustration kind={illustration} />
                </div>
                <div className="mt-4 flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-lg border border-border bg-background text-primary">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <h3 className="text-base font-semibold">{title}</h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
                <ul className="mt-4 space-y-1.5 border-t border-border pt-3.5 text-xs text-secondary-foreground">
                  {points.map((point) => (
                    <li key={point} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-3 shrink-0 text-primary" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="enter-up mt-8 grid gap-4 rounded-xl border border-border bg-surface p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-center">
            <div>
              <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary">
                <Layers className="size-4" aria-hidden="true" />
              </span>
              <p className="mt-3 text-base font-semibold">
                Ready to see your team&apos;s workspace?
              </p>
              <p className="mt-1 max-w-lg text-sm text-muted-foreground">
                Create an engineer account or sign in to your existing account. Every incident,
                comment and status change is saved to the shared record.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {isAuthenticated ? (
                  <Button asChild>
                    <Link to="/dashboard">
                      Open dashboard
                      <ArrowUpRight aria-hidden="true" />
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Button asChild variant="outline">
                      <Link to="/login">Sign in</Link>
                    </Button>
                    <Button asChild>
                      <Link to="/register">Get started</Link>
                    </Button>
                  </>
                )}
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-2.5 rounded-xl border border-border bg-background/60 p-4 text-xs">
              {[
                ['Record', 'Title, service, category, priority'],
                ['Ownership', 'Reporter and active assignee'],
                ['Workflow', 'Reported → Investigating → Monitoring → Resolved'],
                ['History', 'Activity timeline and resolution notes'],
              ].map(([term, detail]) => (
                <div key={term} className="rounded-lg border border-border/70 bg-card/70 p-3">
                  <dt className="font-mono text-[10px] tracking-wide text-muted-foreground uppercase">
                    {term}
                  </dt>
                  <dd className="mt-1.5 leading-relaxed text-secondary-foreground">{detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>
    </div>
  );
}
