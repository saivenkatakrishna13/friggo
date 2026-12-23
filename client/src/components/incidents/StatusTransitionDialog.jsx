import { useRef, useState } from 'react';
import { ArrowRight, Loader2, UserPlus } from 'lucide-react';
import ConflictPanel from '@/components/incidents/ConflictPanel';
import Modal from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useUpdateStatus } from '@/hooks/useIncidents';
import { useToast } from '@/toast/useToast';
import { STATUS_LABELS } from '@/utils/constants';
import { getErrorMessage } from '@/utils/errors';
import { CONFLICT_TYPES, classifyIncidentConflict } from '@/utils/incidentConflicts';

const DESCRIPTIONS = {
  start_investigation:
    'The incident moves from Reported to Investigating. An active assignee is required.',
  start_monitoring:
    'The incident moves from Investigating to Monitoring while the fix is observed.',
  return_to_investigation: 'The incident returns from Monitoring to Investigating for more work.',
};

export default function StatusTransitionDialog({
  open,
  incident,
  action,
  onClose,
  onFetchLatest,
  onRequestAssign,
}) {
  const updateStatus = useUpdateStatus();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [conflict, setConflict] = useState(null);
  const [latest, setLatest] = useState(null);
  const [loadingLatest, setLoadingLatest] = useState(false);
  const pendingRef = useRef(false);

  if (!incident || !action) {
    return null;
  }

  const stale = conflict?.type === CONFLICT_TYPES.STALE_VERSION;

  async function submit(version) {
    if (pendingRef.current) {
      return;
    }
    pendingRef.current = true;
    setSubmitting(true);
    setConflict(null);
    try {
      await updateStatus.mutateAsync({
        id: incident.id,
        payload: { status: action.nextStatus, version },
      });
      toast.success(`Status changed to ${STATUS_LABELS[action.nextStatus] ?? action.nextStatus}.`);
      onClose?.();
    } catch (error) {
      const classified = classifyIncidentConflict(error);
      setConflict({
        type: classified.type,
        message:
          classified.type === CONFLICT_TYPES.OTHER ? getErrorMessage(error) : classified.message,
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
        if (fresh.status === action.nextStatus) {
          setConflict({
            type: CONFLICT_TYPES.UNCHANGED_STATUS,
            message: `The latest version is already in ${STATUS_LABELS[fresh.status]} status.`,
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
    if (
      !latest ||
      submitting ||
      latest.status === action.nextStatus ||
      latest.status === 'resolved'
    ) {
      return;
    }
    submit(latest.version);
  }

  const missingAssignee =
    conflict?.type === CONFLICT_TYPES.MISSING_ACTIVE_ASSIGNEE &&
    action.id === 'start_investigation';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={action.label}
      description={`${incident.incidentNumber} · ${incident.title}`}
      size="sm"
      preventClose={submitting}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => submit(incident.version)}
            disabled={submitting || stale}
            aria-busy={submitting}
          >
            {submitting ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <ArrowRight aria-hidden="true" />
            )}
            {submitting ? 'Updating…' : 'Confirm status change'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <p className="text-secondary-foreground">{DESCRIPTIONS[action.id]}</p>
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface/60 p-3">
          <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium">
            {STATUS_LABELS[incident.status] ?? incident.status}
          </span>
          <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span className="rounded-full border border-border bg-accent px-2 py-0.5 text-xs font-medium">
            {STATUS_LABELS[action.nextStatus] ?? action.nextStatus}
          </span>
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
            <p className="font-medium">Confirm resubmission on the latest version</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Latest version is {latest.version} and its status is{' '}
              {STATUS_LABELS[latest.status] ?? latest.status}.
            </p>
            <Button
              type="button"
              size="sm"
              className="mt-2.5"
              onClick={handleConfirmResubmit}
              disabled={
                submitting || latest.status === action.nextStatus || latest.status === 'resolved'
              }
            >
              Confirm and submit
            </Button>
          </div>
        ) : null}

        {missingAssignee ? (
          <div className="rounded-lg border border-border bg-surface/60 p-3">
            <p className="text-xs text-muted-foreground">
              The incident needs an active assignee before investigation can start.
            </p>
            {onRequestAssign ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => {
                  onClose?.();
                  onRequestAssign();
                }}
              >
                <UserPlus aria-hidden="true" />
                Assign an engineer
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
