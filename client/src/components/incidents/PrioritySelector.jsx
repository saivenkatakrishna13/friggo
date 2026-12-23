import { useRef, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, Check, Loader2, Minus } from 'lucide-react';
import ConflictPanel from '@/components/incidents/ConflictPanel';
import { Button } from '@/components/ui/button';
import { useUpdatePriority } from '@/hooks/useIncidents';
import { useToast } from '@/toast/useToast';
import { getErrorMessage } from '@/utils/errors';
import { CONFLICT_TYPES, classifyIncidentConflict } from '@/utils/incidentConflicts';
import { cn } from '@/lib/utils';

const PRIORITY_OPTIONS = [
  {
    value: 'P1',
    label: 'Critical',
    description: 'Widespread outage or safety impact. Act now.',
    Icon: AlertTriangle,
    color: 'var(--priority-p1)',
    bg: 'var(--priority-p1-bg)',
    border: 'var(--priority-p1-border)',
  },
  {
    value: 'P2',
    label: 'High',
    description: 'Major function degraded for many users.',
    Icon: ArrowUp,
    color: 'var(--priority-p2)',
    bg: 'var(--priority-p2-bg)',
    border: 'var(--priority-p2-border)',
  },
  {
    value: 'P3',
    label: 'Medium',
    description: 'Limited impact with a workaround.',
    Icon: Minus,
    color: 'var(--priority-p3)',
    bg: 'var(--priority-p3-bg)',
    border: 'var(--priority-p3-border)',
  },
  {
    value: 'P4',
    label: 'Low',
    description: 'Minor issue. Handle in normal queue.',
    Icon: ArrowDown,
    color: 'var(--priority-p4)',
    bg: 'var(--priority-p4-bg)',
    border: 'var(--priority-p4-border)',
  },
];

export default function PrioritySelector({
  incident,
  disabled = false,
  disabledReason,
  onFetchLatest,
}) {
  const updatePriority = useUpdatePriority();
  const { toast } = useToast();
  const [target, setTarget] = useState(null);
  const [conflict, setConflict] = useState(null);
  const [latest, setLatest] = useState(null);
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [submittingPriority, setSubmittingPriority] = useState(null);
  const pendingRef = useRef(false);
  const buttonRefs = useRef({});

  async function submit(priority, version) {
    if (pendingRef.current) {
      return;
    }
    pendingRef.current = true;
    setSubmittingPriority(priority);
    setConflict(null);
    try {
      const updated = await updatePriority.mutateAsync({
        id: incident.id,
        payload: { priority, version },
      });
      setLatest(null);
      setTarget(null);
      toast.success(`Priority changed to ${priority}.`);
      return updated;
    } catch (error) {
      const classified = classifyIncidentConflict(error);
      if (classified.type === CONFLICT_TYPES.STALE_VERSION) {
        setConflict(classified);
      } else {
        setConflict({ type: classified.type, message: getErrorMessage(error) });
      }
      return null;
    } finally {
      pendingRef.current = false;
      setSubmittingPriority(null);
    }
  }

  function handleSelect(priority) {
    if (disabled || submittingPriority) {
      return;
    }
    if (priority === incident.priority) {
      return;
    }
    if (conflict?.type === CONFLICT_TYPES.STALE_VERSION) {
      // Do not blindly retry during a conflict. User must load latest first.
      return;
    }
    setTarget(priority);
    submit(priority, incident.version);
  }

  async function handleLoadLatest() {
    if (!onFetchLatest || loadingLatest) {
      return;
    }
    setLoadingLatest(true);
    try {
      const fresh = await onFetchLatest();
      if (fresh) {
        setLatest(fresh);
        if (fresh.priority === target) {
          setConflict({
            type: CONFLICT_TYPES.UNCHANGED_PRIORITY,
            message: `The latest version already has priority ${target}.`,
          });
          setTarget(null);
        }
      } else {
        setConflict({
          type: 'other',
          message: 'The latest incident could not be loaded. Try again.',
        });
      }
    } finally {
      setLoadingLatest(false);
    }
  }

  function handleConfirmResubmit() {
    if (!latest || !target || pendingRef.current) {
      return;
    }
    if (latest.priority === target) {
      setConflict({
        type: CONFLICT_TYPES.UNCHANGED_PRIORITY,
        message: `The latest version already has priority ${target}.`,
      });
      return;
    }
    submit(target, latest.version);
  }

  function handleKeyDown(event, index) {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) {
      return;
    }
    event.preventDefault();
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = (index + delta + PRIORITY_OPTIONS.length) % PRIORITY_OPTIONS.length;
    buttonRefs.current[PRIORITY_OPTIONS[nextIndex].value]?.focus();
  }

  return (
    <div className="space-y-2.5">
      <div
        role="radiogroup"
        aria-label="Incident priority"
        aria-disabled={disabled || undefined}
        className="grid gap-1.5"
      >
        {PRIORITY_OPTIONS.map((option, index) => {
          const { Icon } = option;
          const checked = incident.priority === option.value;
          const busy = submittingPriority === option.value;
          const isTarget = target === option.value;
          return (
            <button
              key={option.value}
              ref={(node) => {
                buttonRefs.current[option.value] = node;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={`${option.value} ${option.label}. ${option.description}`}
              tabIndex={checked || (!incident.priority && index === 0) ? 0 : -1}
              disabled={disabled || Boolean(submittingPriority)}
              onClick={() => handleSelect(option.value)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                'press-feedback flex w-full cursor-pointer items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
                checked ? 'ring-1' : 'border-border bg-background/40 hover:bg-accent/50'
              )}
              style={
                checked
                  ? {
                      color: option.color,
                      backgroundColor: option.bg,
                      borderColor: option.border,
                    }
                  : undefined
              }
            >
              <Icon
                className="mt-0.5 size-3.5 shrink-0"
                style={{ color: checked ? option.color : 'var(--muted-foreground)' }}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-1.5 text-xs font-semibold">
                  <span>{option.value}</span>
                  <span>{option.label}</span>
                  {checked ? (
                    <span className="text-[10px] font-normal opacity-85">(current)</span>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug font-normal text-muted-foreground">
                  {option.description}
                </span>
              </span>
              {busy || (isTarget && submittingPriority) ? (
                <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin" aria-hidden="true" />
              ) : checked ? (
                <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
      </div>

      {disabled && disabledReason ? (
        <p className="text-xs text-muted-foreground">{disabledReason}</p>
      ) : null}

      {conflict ? (
        <>
          <ConflictPanel
            conflict={conflict}
            onLoadLatest={
              conflict.type === CONFLICT_TYPES.STALE_VERSION ? handleLoadLatest : undefined
            }
            loadingLatest={loadingLatest}
          />
          {conflict.type === CONFLICT_TYPES.STALE_VERSION && latest && target ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface/60 p-2.5 text-xs">
              <span>
                Set priority to <span className="font-semibold">{target}</span> on latest version{' '}
                <span className="mono-id">{latest.version}</span>?
              </span>
              <Button
                type="button"
                size="sm"
                onClick={handleConfirmResubmit}
                disabled={Boolean(submittingPriority)}
              >
                Confirm new priority
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
