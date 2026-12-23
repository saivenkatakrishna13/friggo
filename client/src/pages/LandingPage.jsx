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
      'The team investigates with the full description, ownership and timeline in view. The incident node stays amber while the incident is open and work is in progress.',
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
      'When a fix is in place, the incident can move to Monitoring while the team confirms recovery. During this recovery stage the incident node turns green. Monitoring here is a manual incident status.',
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
      'Resolution notes, the resolver and the closing time remain with the incident. The node stays green and the timeline keeps the full path from report to resolution.',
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
  },
  {
    Icon: UserRound,
    title: 'Clear ownership',
    description:
      'Every incident records who reported it and who owns it. Filter by me or find active work that has no owner yet.',
  },
  {
    Icon: History,
    title: 'A timeline that stays readable',
    description:
      'Status, priority and ownership changes appear as plain entries with the actor and time, linked to the incident record.',
  },
];

function isRecoveryStage(stage) {
  return stage === 'monitoring' || stage === 'resolved';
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
      <section className="border-b border-border">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pt-12 pb-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,500px)] lg:items-center lg:gap-12 lg:pt-18 lg:pb-18">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-cyan" aria-hidden="true" />
              Incident management workspace
            </div>

            <h1 className="mt-5 text-4xl font-semibold tracking-[-0.03em] sm:text-5xl lg:text-[3.25rem] lg:leading-[1.06]">
              Resolve incidents.
              <br />
              <span className="text-primary">Restore confidence.</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Bring incident reporting, ownership and resolution into one workspace built for
              engineering teams.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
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

            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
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

          <div className="rounded-2xl border border-border bg-surface p-3 shadow-[0_18px_50px_rgba(0,0,0,0.18)] sm:p-4">
            <div className="flex items-center justify-between gap-3 px-1 pb-2">
              <div>
                <p className="text-sm font-semibold">Service network</p>
                <p className="text-xs text-muted-foreground">Workflow stage preview</p>
              </div>
              <span className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                Illustration
              </span>
            </div>

            <div className="h-[280px] w-full sm:h-[330px]">
              <ServiceNetworkIllustration stage={stage} />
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
                    className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none ${
                      selected
                        ? 'border-primary bg-accent text-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 rounded-lg border border-border bg-background p-3">
              <p className="text-xs font-medium text-foreground">
                {activeStage.label}
                <span className="ml-2 font-normal text-muted-foreground">
                  {recovery
                    ? 'Incident node green during recovery'
                    : 'Incident node amber while open'}
                </span>
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {activeStage.description}
              </p>
            </div>

            <p className="mt-3 flex items-start gap-2 px-1 text-[11px] leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>Select a stage to preview how your team updates an incident.</span>
            </p>
          </div>
        </div>
      </section>

      <section id="workflow" className="scroll-mt-20 border-b border-border bg-surface/35 py-16">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="section-label">Workflow</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              A clear path from report to resolution
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Select a stage to see how the illustration and the shared record move together.
            </p>
          </div>

          <div
            className="mt-7 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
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
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none ${
                    selected
                      ? 'border-primary bg-card shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                      : 'border-border bg-background/60 hover:border-muted-foreground/40 hover:bg-card'
                  }`}
                >
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-lg border ${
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

          <div className="mt-4 rounded-xl border border-border bg-card p-5 sm:p-6">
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
          <div className="max-w-2xl">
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
            {PRODUCT_FEATURES.map(({ Icon, title, description }) => (
              <div key={title} className="rounded-xl border border-border bg-card p-5">
                <span className="flex size-9 items-center justify-center rounded-lg border border-border bg-background text-primary">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {description}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-5">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary">
                <Layers className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">Ready to see your team&apos;s workspace?</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Create an engineer account or sign in to your existing account.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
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
        </div>
      </section>
    </div>
  );
}
