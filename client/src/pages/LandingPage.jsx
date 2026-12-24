import { useEffect, useRef, useState } from 'react';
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
import AmbientSpotlight from '@/components/landing/AmbientSpotlight';
import ServiceNetworkIllustration from '@/components/landing/ServiceNetworkIllustration';
import Magnetic from '@/components/common/Magnetic';
import MotionReveal from '@/components/common/MotionReveal';
import SpotlightCard from '@/components/common/SpotlightCard';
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

const STAGE_ACCENTS = {
  reported: 'var(--network-incident-amber)',
  investigating: 'var(--primary)',
  monitoring: 'var(--cyan)',
  resolved: 'var(--network-incident-green)',
};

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
          y="19"
          width="112"
          height="17"
          rx="8.5"
          fill="var(--background)"
          stroke="var(--border)"
          className="ill-search-field"
        />
        <g className="ill-search">
          <circle cx="31" cy="27.5" r="3.4" fill="none" stroke="var(--primary)" strokeWidth="1.6" />
          <path
            d="M33.5 30 36 32.5"
            stroke="var(--primary)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>
        <rect
          x="42"
          y="25.5"
          width="62"
          height="5"
          rx="2.5"
          fill="var(--muted-foreground)"
          opacity="0.38"
          className="ill-search-text"
        />
        <g className="ill-filters">
          <rect
            x="140"
            y="22"
            width="24"
            height="11"
            rx="5.5"
            fill="var(--primary)"
            fillOpacity="0.18"
            stroke="var(--primary)"
            strokeOpacity="0.55"
            strokeWidth="0.8"
          />
          <rect x="147" y="26" width="10" height="3" rx="1.5" fill="var(--primary)" />
          <rect x="170" y="22" width="16" height="11" rx="5.5" fill="var(--muted)" />
          <rect x="190" y="22" width="10" height="11" rx="5.5" fill="var(--muted)" />
        </g>
        {[0, 1, 2].map((row) => (
          <g key={row} transform={`translate(20 ${44 + row * 13})`}>
            <g className="ill-row" style={{ '--i': row }}>
              {row !== 1 ? (
                <rect
                  x="-4"
                  y="-3"
                  width="188"
                  height="12"
                  rx="5"
                  fill="var(--primary)"
                  fillOpacity="0.1"
                  className="ill-match"
                  style={{ '--i': row }}
                />
              ) : null}
              <rect
                width="26"
                height="7"
                rx="3.5"
                fill={
                  row === 0
                    ? 'var(--primary)'
                    : row === 2
                      ? 'var(--cyan)'
                      : 'var(--muted-foreground)'
                }
                opacity={row === 1 ? 0.4 : 0.8}
              />
              <rect
                x="34"
                width={row === 1 ? 96 : 124}
                height="7"
                rx="3.5"
                fill="var(--muted)"
                className="ill-row-title"
              />
              <rect
                x="170"
                width="30"
                height="7"
                rx="3.5"
                fill={row === 0 ? 'var(--cyan)' : 'var(--primary)'}
                opacity={0.45 + row * 0.12}
                className="ill-chip"
                style={{ '--i': row }}
              />
            </g>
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
          d="M42 48H178"
          fill="none"
          stroke="var(--primary)"
          strokeWidth="1.4"
          opacity="0.5"
          strokeLinecap="round"
          className="ill-owner-link"
        />
        <g className="ill-link-pulse">
          <path d="M60 44.5h10M132 44.5h10" stroke="var(--cyan)" strokeWidth="1.2" opacity="0.65" />
        </g>
        <circle cx="42" cy="48" r="14" fill="var(--background)" stroke="var(--border)" />
        <circle cx="42" cy="43" r="4.2" fill="var(--muted-foreground)" opacity="0.7" />
        <path d="M34 57c1.6-4 4.4-6 8-6s6.4 2 8 6" fill="var(--muted-foreground)" opacity="0.55" />
        <g className="ill-owner-wrap">
          <circle
            cx="110"
            cy="48"
            r="25"
            fill="none"
            stroke="var(--primary)"
            strokeWidth="1.2"
            className="ill-owner-ring"
          />
          <circle cx="110" cy="48" r="20" fill="var(--primary)" className="ill-owner" />
          <circle cx="110" cy="43" r="5.5" fill="var(--primary-foreground)" />
          <path d="M99 60c2-5 6-7.5 11-7.5s9 2.5 11 7.5" fill="var(--primary-foreground)" />
        </g>
        <circle cx="178" cy="48" r="14" fill="var(--background)" stroke="var(--border)" />
        <circle cx="178" cy="43" r="4.2" fill="var(--muted-foreground)" opacity="0.7" />
        <path d="M170 57c1.6-4 4.4-6 8-6s6.4 2 8 6" fill="var(--muted-foreground)" opacity="0.55" />
        <circle cx="194" cy="24" r="3.2" fill="var(--cyan)" opacity="0.85" className="ill-badge" />
        <circle cx="42" cy="48" r="3.6" fill="var(--cyan)" className="ill-assign-pulse" />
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
      <path d="M34 23v50" stroke="var(--border)" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M34 23v50"
        stroke="var(--primary)"
        strokeWidth="2"
        strokeLinecap="round"
        className="ill-timeline-progress"
      />
      {[0, 1, 2, 3].map((row) => (
        <g key={row} transform={`translate(0 ${row * 16})`}>
          <g className="ill-row" style={{ '--i': row }}>
            {row === 1 ? (
              <rect
                x="44"
                y="16"
                width="140"
                height="18"
                rx="6"
                fill="var(--primary)"
                fillOpacity="0.08"
                className="ill-timeline-hl"
              />
            ) : null}
            <circle
              cx="34"
              cy="24"
              r="8"
              fill="none"
              stroke={row === 0 ? 'var(--primary)' : 'var(--cyan)'}
              strokeWidth="1.1"
              className="ill-node-ring"
              style={{ '--i': row }}
            />
            <circle
              cx="34"
              cy="24"
              r="5"
              fill={row === 0 ? 'var(--primary)' : row === 1 ? 'var(--cyan)' : 'var(--border)'}
              className="ill-node"
            />
            <rect
              x="48"
              y="20"
              width={row === 2 ? 84 : 112}
              height="7"
              rx="3.5"
              fill="var(--muted)"
              className="ill-entry"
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
        </g>
      ))}
    </svg>
  );
}

export default function LandingPage() {
  const { status } = useAuth();
  const [stage, setStage] = useState('reported');
  const location = useLocation();
  const heroRef = useRef(null);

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
  const activeAccent = STAGE_ACCENTS[activeStage.id];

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
      <section ref={heroRef} className="relative overflow-hidden border-b border-border">
        <div aria-hidden="true" className="hero-glow pointer-events-none absolute inset-0" />
        <div
          aria-hidden="true"
          className="ambient-grid pointer-events-none absolute inset-0 opacity-60"
        />
        <AmbientSpotlight targetRef={heroRef} variant="hero" />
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
                <Magnetic reflection>
                  <Button asChild size="lg">
                    <Link to="/dashboard">
                      Open dashboard
                      <ArrowUpRight aria-hidden="true" />
                    </Link>
                  </Button>
                </Magnetic>
              ) : (
                <Magnetic reflection>
                  <Button asChild size="lg">
                    <Link to="/register">
                      Get started
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                </Magnetic>
              )}
              <Magnetic reflection>
                <Button type="button" size="lg" variant="outline" onClick={exploreWorkflow}>
                  Explore platform
                </Button>
              </Magnetic>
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
                  style={{ '--dot-color': activeAccent }}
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
                    data-selected={selected ? 'true' : 'false'}
                    style={{ '--stage-accent': STAGE_ACCENTS[item.id] }}
                    onClick={() => setStage(item.id)}
                    className="stage-button inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-200 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <Icon className="stage-button-icon size-3.5" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 rounded-lg border border-border bg-background p-3">
              <div key={activeStage.id} className="stage-swap">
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
          <MotionReveal className="max-w-2xl">
            <p className="section-label">Workflow</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              A clear path from report to resolution
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Select a stage to see what the team records at each step. Every change is made by the
              team and saved to the incident record.
            </p>
          </MotionReveal>

          <div
            className="mt-7 hidden items-center gap-2 sm:flex"
            aria-hidden="true"
            style={{ '--stage-accent': activeAccent }}
          >
            {WORKFLOW_STAGES.map((item, index) => {
              const reached = index <= activeStageIndex;
              return (
                <div key={item.id} className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="h-1 flex-1 overflow-hidden rounded-full bg-border">
                    <span
                      className="workflow-segment-fill block h-full w-full origin-left"
                      style={{ transform: reached ? 'scaleX(1)' : 'scaleX(0)' }}
                    />
                  </span>
                  <span
                    className={`font-mono text-[10px] tracking-wide transition-colors duration-300 ${
                      index === activeStageIndex
                        ? 'text-[var(--stage-accent)]'
                        : 'text-muted-foreground'
                    }`}
                  >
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
                <MotionReveal key={item.id} delay={staggerDelay(index, 70)} y={16} className="flex">
                  <SpotlightCard
                    as="button"
                    type="button"
                    aria-pressed={selected}
                    data-selected={selected ? 'true' : 'false'}
                    onClick={() => setStage(item.id)}
                    style={{ '--stage-accent': STAGE_ACCENTS[item.id] }}
                    className="workflow-card flex min-h-11 w-full cursor-pointer items-start gap-3 rounded-xl border border-border p-4 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <span className="workflow-icon flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground">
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
                  </SpotlightCard>
                </MotionReveal>
              );
            })}
          </div>

          <MotionReveal delay={100} y={16} className="mt-4">
            <div
              className="workflow-panel surface-raised rounded-xl border border-border bg-card p-5 sm:p-6"
              style={{ '--stage-accent': activeAccent }}
            >
              <div key={activeStage.id} className="stage-swap workflow-panel-body">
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
                    <li
                      key={highlight}
                      className="flex items-start gap-2 text-secondary-foreground"
                    >
                      <Check
                        className="stage-highlight-icon mt-0.5 size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{highlight}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </MotionReveal>
        </div>
      </section>

      <section id="platform" className="scroll-mt-20 border-b border-border py-16">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <MotionReveal className="max-w-2xl">
            <p className="section-label">Inside the workspace</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Built around the shared incident record
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
              IncidentFlow keeps the queue, dashboard and timeline connected to the same source of
              truth.
            </p>
          </MotionReveal>

          <div className="mt-7 grid gap-4 md:grid-cols-3">
            {PRODUCT_FEATURES.map(({ Icon, title, description, points, illustration }, index) => (
              <MotionReveal
                key={title}
                delay={staggerDelay(index, 80)}
                y={20}
                className="flex"
                style={{ '--feature-index': index }}
              >
                <SpotlightCard
                  tilt
                  className="feature-card flex w-full flex-col rounded-xl border border-border bg-card p-5"
                >
                  <div className="spotlight-depth overflow-hidden rounded-lg border border-border/70 bg-background/60">
                    <FeatureIllustration kind={illustration} />
                  </div>
                  <div className="mt-4 flex items-center gap-2.5">
                    <span className="flex size-8 items-center justify-center rounded-lg border border-border bg-background text-primary">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-semibold">{title}</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                  <ul className="mt-4 space-y-1.5 border-t border-border pt-3.5 text-xs text-secondary-foreground">
                    {points.map((point) => (
                      <li key={point} className="flex items-start gap-2">
                        <Check className="mt-0.5 size-3 shrink-0 text-primary" aria-hidden="true" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </SpotlightCard>
              </MotionReveal>
            ))}
          </div>

          <MotionReveal delay={100} y={18} className="mt-8">
            <div className="grid gap-4 rounded-xl border border-border bg-surface p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:items-center">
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
                    <Magnetic reflection>
                      <Button asChild>
                        <Link to="/dashboard">
                          Open dashboard
                          <ArrowUpRight aria-hidden="true" />
                        </Link>
                      </Button>
                    </Magnetic>
                  ) : (
                    <>
                      <Button asChild variant="outline">
                        <Link to="/login">Sign in</Link>
                      </Button>
                      <Magnetic reflection>
                        <Button asChild>
                          <Link to="/register">Get started</Link>
                        </Button>
                      </Magnetic>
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
          </MotionReveal>
        </div>
      </section>
    </div>
  );
}
