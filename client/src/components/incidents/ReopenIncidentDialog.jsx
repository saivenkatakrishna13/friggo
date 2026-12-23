import { useRef, useState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import ConflictPanel from '@/components/incidents/ConflictPanel';
import EngineerSelector from '@/components/incidents/EngineerSelector';
import Modal from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { useReopenIncident } from '@/hooks/useIncidents';
import { useAuth } from '@/auth/useAuth';
import { useToast } from '@/toast/useToast';
import { getErrorMessage } from '@/utils/errors';
import { CONFLICT_TYPES, classifyIncidentConflict } from '@/utils/incidentConflicts';
import { canProvideReopenAssignee, toIdString } from '@/utils/incidentPermissions';
import { STATUS_LABELS } from '@/utils/constants';
import { LIMITS, validateReopenReason } from '@/utils/incidentMutations';
import { formatUtcDateTime } from '@/utils/format';

export default function ReopenIncidentDialog({ open, incident, onClose, onFetchLatest }) {
  const { user } = useAuth();
  const reopenIncident = useReopenIncident();
  const { toast } = useToast();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [replacement, setReplacement] = useState(null);
  const [showReplacement, setShowReplacement] = useState(false);
  const [conflict, setConflict] = useState(null);
  const [latest, setLatest] = useState(null);
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const pendingRef = useRef(false);

  const missingAssignee = Boolean(incident) && !incident.assignedTo;

  if (!incident) {
    return null;
  }

  const permitted = canProvideReopenAssignee(user, incident);
  const stale = conflict?.type === CONFLICT_TYPES.STALE_VERSION;
  const needsReplacement =
    missingAssignee ||
    conflict?.type === CONFLICT_TYPES.MISSING_ACTIVE_ASSIGNEE ||
    conflict?.type === CONFLICT_TYPES.REOPEN_ASSIGNEE_FORBIDDEN ||
    conflict?.type === CONFLICT_TYPES.REOPEN_REPLACEMENT_NOT_ALLOWED;
  const replacementVisible = permitted && (showReplacement || needsReplacement);

  function buildPayload(version, withReplacement) {
    const payload = { reason: reason.trim(), version };
    if (withReplacement && replacement) {
      payload.assignedTo = replacement;
    }
    return payload;
  }

  async function submit(version) {
    if (pendingRef.current) {
      return;
    }
    const validation = validateReopenReason(reason);
    if (validation) {
      setReasonError(validation);
      return;
    }
    pendingRef.current = true;
    setSubmitting(true);
    setReasonError('');
    setConflict(null);
    try {
      await reopenIncident.mutateAsync({
        id: incident.id,
        payload: buildPayload(version, replacementVisible),
      });
      toast.success(`${incident.incidentNumber} reopened and moved to Investigating.`);
      onClose?.();
    } catch (error) {
      const classified = classifyIncidentConflict(error);
      setConflict({
        type: classified.type,
        message:
          classified.type === CONFLICT_TYPES.OTHER ? getErrorMessage(error) : classified.message,
      });
      if (classified.type === CONFLICT_TYPES.MISSING_ACTIVE_ASSIGNEE && permitted) {
        setShowReplacement(true);
      }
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
        if (fresh.status !== 'resolved') {
          setConflict({
            type: CONFLICT_TYPES.NOT_RESOLVED,
            message: 'The latest version is no longer resolved, so it cannot be reopened.',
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
    if (!latest || submitting || latest.status !== 'resolved') {
      return;
    }
    submit(latest.version);
  }

  const replacementMissingAndRequired =
    needsReplacement &&
    permitted &&
    !replacement &&
    conflict?.type === CONFLICT_TYPES.MISSING_ACTIVE_ASSIGNEE;
  const forbidden = conflict?.type === CONFLICT_TYPES.REOPEN_ASSIGNEE_FORBIDDEN && !permitted;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Reopen incident"
      description={`${incident.incidentNumber} · ${incident.title}`}
      preventClose={submitting}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => submit(incident.version)}
            disabled={
              submitting ||
              stale ||
              !reason.trim() ||
              replacementMissingAndRequired ||
              (missingAssignee && permitted && !replacement)
            }
            aria-busy={submitting}
          >
            {submitting ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw aria-hidden="true" />
            )}
            {submitting ? 'Reopening…' : 'Reopen incident'}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="rounded-lg border border-border bg-surface/60 p-3">
          <p className="text-xs text-muted-foreground">Current resolution</p>
          <p className="mt-1.5 leading-relaxed break-words whitespace-pre-wrap text-secondary-foreground">
            {incident.resolutionNotes || 'No resolution notes were recorded.'}
          </p>
          <dl className="mt-2.5 grid gap-2 border-t border-border pt-2.5 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Resolved by</dt>
              <dd className="mt-0.5 font-medium">{incident.resolvedBy?.name || 'Unknown user'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Resolved at (UTC)</dt>
              <dd className="mt-0.5 font-medium">{formatUtcDateTime(incident.resolvedAt)}</dd>
            </div>
          </dl>
          <p className="mt-2.5 text-xs text-muted-foreground">
            The previous resolution stays in the activity history. The incident returns to
            Investigating and the resolution details are cleared.
          </p>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="reopen-reason" className="field-label">
              Reason for reopening
            </label>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {reason.length} / {LIMITS.REOPEN_REASON_MAX}
            </span>
          </div>
          <Textarea
            id="reopen-reason"
            data-autofocus
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              if (reasonError) {
                setReasonError('');
              }
            }}
            rows={4}
            maxLength={LIMITS.REOPEN_REASON_MAX}
            placeholder="Describe why the incident must be reopened."
            disabled={submitting}
            aria-invalid={Boolean(reasonError) || undefined}
            aria-describedby={reasonError ? 'reopen-reason-error' : 'reopen-reason-hint'}
          />
          {reasonError ? (
            <p id="reopen-reason-error" className="mt-1.5 text-xs text-[var(--danger)]">
              {reasonError}
            </p>
          ) : (
            <p id="reopen-reason-hint" className="mt-1.5 text-xs text-muted-foreground">
              Required. The incident returns to Investigating.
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

        {needsReplacement ? (
          <div className="space-y-2.5 rounded-lg border border-border bg-surface/60 p-3">
            <p className="text-sm font-semibold">Replacement assignee</p>
            {permitted ? (
              <>
                <p className="text-xs text-muted-foreground">
                  {missingAssignee
                    ? 'This incident has no assignee. Select an active engineer to own it after reopening.'
                    : 'The current assignee is missing or inactive. Select an active engineer to replace them.'}{' '}
                  Your reason is kept while you choose.
                </p>
                <EngineerSelector
                  id="reopen-engineer-selector"
                  value={replacement}
                  onChange={setReplacement}
                  allowUnassign={false}
                  currentAssigneeId={toIdString(incident.assignedTo)}
                  disabled={submitting}
                  label="Replacement engineer"
                />
                {conflict?.type === CONFLICT_TYPES.REOPEN_REPLACEMENT_NOT_ALLOWED ? (
                  <p className="text-xs text-muted-foreground">
                    The server allows a replacement only when the current assignee is inactive or
                    missing.
                  </p>
                ) : null}
                {conflict?.type === CONFLICT_TYPES.MISSING_ACTIVE_ASSIGNEE && replacement ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => submit(incident.version)}
                    disabled={submitting || stale || !reason.trim()}
                  >
                    Reopen with replacement assignee
                  </Button>
                ) : null}
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Only an admin or the incident reporter can provide a replacement assignee. The
                reason is kept. An admin or the reporter can reopen with a replacement, or an admin
                can update the assignment.
              </p>
            )}
          </div>
        ) : null}

        {permitted && !needsReplacement && !replacementVisible ? (
          <p className="text-xs text-muted-foreground">
            A replacement assignee can be supplied only if the current assignee is inactive or
            missing.
          </p>
        ) : null}

        {stale && latest ? (
          <div className="rounded-lg border border-border bg-surface/60 p-3">
            <p className="text-sm font-medium">Confirm resubmission on the latest version</p>
            <p className="mt-1 text-xs text-muted-foreground">
              The latest save has status {STATUS_LABELS[latest.status] ?? latest.status}. Your
              reason and replacement choice are kept.
            </p>
            {latest.status === 'resolved' ? (
              <Button
                type="button"
                size="sm"
                className="mt-2.5"
                onClick={handleConfirmResubmit}
                disabled={
                  submitting || !reason.trim() || (missingAssignee && permitted && !replacement)
                }
              >
                Confirm and reopen latest version
              </Button>
            ) : null}
          </div>
        ) : null}

        {forbidden ? (
          <p className="text-xs text-muted-foreground">
            Ask an admin or the incident reporter to reopen this incident with a replacement
            assignee.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
