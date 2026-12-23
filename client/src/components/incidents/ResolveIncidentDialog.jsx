import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import ConflictPanel from '@/components/incidents/ConflictPanel';
import PriorityBadge from '@/components/common/PriorityBadge';
import Modal from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { useResolveIncident } from '@/hooks/useIncidents';
import { useToast } from '@/toast/useToast';
import { STATUS_LABELS } from '@/utils/constants';
import { getErrorMessage } from '@/utils/errors';
import { CONFLICT_TYPES, classifyIncidentConflict } from '@/utils/incidentConflicts';
import { LIMITS, validateResolutionNotes } from '@/utils/incidentMutations';

const SUCCESS_ANIMATION_MS = 850;

export default function ResolveIncidentDialog({ open, incident, onClose, onFetchLatest }) {
  const resolveIncident = useResolveIncident();
  const { toast } = useToast();
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(null);
  const [latest, setLatest] = useState(null);
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const pendingRef = useRef(false);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  if (!incident) {
    return null;
  }

  const stale = conflict?.type === CONFLICT_TYPES.STALE_VERSION;
  const trimmed = notes.trim();

  function handleClose() {
    if (submitting && !success) {
      return;
    }
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
    }
    onClose?.();
  }

  async function submit(version) {
    if (pendingRef.current) {
      return;
    }
    const validation = validateResolutionNotes(notes);
    if (validation) {
      setError(validation);
      return;
    }
    pendingRef.current = true;
    setSubmitting(true);
    setError('');
    setConflict(null);
    try {
      await resolveIncident.mutateAsync({
        id: incident.id,
        payload: { resolutionNotes: trimmed, version },
      });
      setSuccess(true);
      toast.success(`${incident.incidentNumber} resolved.`);
      closeTimerRef.current = window.setTimeout(() => {
        onClose?.();
      }, SUCCESS_ANIMATION_MS);
    } catch (err) {
      const classified = classifyIncidentConflict(err);
      setConflict({
        type: classified.type,
        message:
          classified.type === CONFLICT_TYPES.OTHER ? getErrorMessage(err) : classified.message,
      });
      setLatest(null);
    } finally {
      pendingRef.current = false;
      setSubmitting(false);
    }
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
        if (fresh.status !== 'monitoring') {
          setConflict({
            type:
              fresh.status === 'resolved'
                ? CONFLICT_TYPES.ALREADY_RESOLVED
                : CONFLICT_TYPES.WRONG_RESOLVE_STATE,
            message:
              fresh.status === 'resolved'
                ? 'The latest version is already resolved.'
                : 'The latest version is no longer in Monitoring status, so it cannot be resolved.',
          });
        }
      } else {
        setConflict({ type: 'other', message: 'The latest incident could not be loaded.' });
      }
    } finally {
      setLoadingLatest(false);
    }
  }

  function handleConfirmResubmit() {
    if (!latest || submitting || latest.status !== 'monitoring') {
      return;
    }
    submit(latest.version);
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Resolve incident"
      description="Record what fixed the incident. The resolver and the time are recorded automatically."
      preventClose={submitting && !success}
      footer={
        success ? null : (
          <>
            <Button type="button" variant="outline" onClick={handleClose} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => submit(incident.version)}
              disabled={submitting || stale || !trimmed}
              aria-busy={submitting}
            >
              {submitting ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 aria-hidden="true" />
              )}
              {submitting ? 'Resolving…' : 'Resolve incident'}
            </Button>
          </>
        )
      }
    >
      {success ? (
        <div className="flex flex-col items-center gap-2.5 py-6 text-center" role="status">
          <span className="success-pop flex size-12 items-center justify-center rounded-full bg-[var(--success-surface)] text-[var(--success)]">
            <CheckCircle2 className="size-6" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold">Incident resolved</p>
          <p className="text-xs text-muted-foreground">
            Resolution notes, the resolver and the time are saved.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-surface/60 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mono-id text-muted-foreground">{incident.incidentNumber}</span>
              <PriorityBadge priority={incident.priority} showDescriptor />
            </div>
            <p className="mt-1.5 text-sm font-medium break-words">{incident.title}</p>
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="resolve-notes" className="field-label">
                Resolution notes
              </label>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {notes.length} / {LIMITS.RESOLUTION_NOTES_MAX}
              </span>
            </div>
            <Textarea
              id="resolve-notes"
              data-autofocus
              value={notes}
              onChange={(event) => {
                setNotes(event.target.value);
                if (error) {
                  setError('');
                }
              }}
              rows={6}
              maxLength={LIMITS.RESOLUTION_NOTES_MAX}
              placeholder="Describe the root cause and the fix that was applied."
              disabled={submitting}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? 'resolve-notes-error' : 'resolve-notes-hint'}
            />
            {error ? (
              <p id="resolve-notes-error" className="mt-1.5 text-xs text-[var(--danger)]">
                {error}
              </p>
            ) : (
              <p id="resolve-notes-hint" className="mt-1.5 text-xs text-muted-foreground">
                Required. The incident moves to Resolved.
              </p>
            )}
          </div>

          {conflict ? (
            <ConflictPanel
              conflict={conflict}
              onLoadLatest={stale ? handleLoadLatest : undefined}
              loadingLatest={loadingLatest}
            />
          ) : null}

          {stale && latest ? (
            <div className="rounded-lg border border-border bg-surface/60 p-3">
              <p className="text-sm font-medium">Confirm resubmission on the latest version</p>
              <p className="mt-1 text-xs text-muted-foreground">
                The latest save has status {STATUS_LABELS[latest.status] ?? latest.status}. Your
                resolution notes are kept.
              </p>
              <Button
                type="button"
                size="sm"
                className="mt-2.5"
                onClick={handleConfirmResubmit}
                disabled={submitting || latest.status !== 'monitoring'}
              >
                Confirm and resolve latest version
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
