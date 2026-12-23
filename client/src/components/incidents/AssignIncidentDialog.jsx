import { useEffect, useRef, useState } from 'react';
import { Loader2, UserMinus, UserPlus } from 'lucide-react';
import ConflictPanel from '@/components/incidents/ConflictPanel';
import EngineerSelector from '@/components/incidents/EngineerSelector';
import UserAvatar from '@/components/common/UserAvatar';
import Modal from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAssignIncident } from '@/hooks/useIncidents';
import { useAuth } from '@/auth/useAuth';
import { useToast } from '@/toast/useToast';
import { getErrorMessage } from '@/utils/errors';
import { CONFLICT_TYPES, classifyIncidentConflict } from '@/utils/incidentConflicts';
import {
  canManageAssignment,
  getAssignmentCapabilities,
  toIdString,
} from '@/utils/incidentPermissions';

export default function AssignIncidentDialog({ open, incident, onClose, onFetchLatest }) {
  const { user } = useAuth();
  const assignIncident = useAssignIncident();
  const { toast } = useToast();
  const [selected, setSelected] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [conflict, setConflict] = useState(null);
  const [latest, setLatest] = useState(null);
  const [loadingLatest, setLoadingLatest] = useState(false);
  const initializedRef = useRef(false);
  const pendingRef = useRef(false);

  const currentAssigneeId = toIdString(incident?.assignedTo);
  const capabilities = getAssignmentCapabilities(user, incident);

  useEffect(() => {
    if (open && incident && !initializedRef.current) {
      initializedRef.current = true;
      setSelected(currentAssigneeId);
      setConflict(null);
      setLatest(null);
      setSubmitting(false);
    }
    if (!open) {
      initializedRef.current = false;
    }
  }, [open, incident, currentAssigneeId]);

  if (!incident) {
    return null;
  }

  const allowUnassign = capabilities.canUnassignAny || capabilities.canUnassignSelf;
  const unchanged = selected === currentAssigneeId;

  function reasonForTarget(nextId) {
    if (!canManageAssignment(user, incident, nextId)) {
      if (nextId === null) {
        return 'Only an admin can unassign another engineer.';
      }
      return 'You do not have permission to change the assignment to this engineer.';
    }
    if (nextId === currentAssigneeId) {
      return nextId === null
        ? 'This incident is already unassigned.'
        : 'This engineer is already assigned.';
    }
    return null;
  }

  const targetReason = reasonForTarget(selected);

  async function submit(nextId, version) {
    if (pendingRef.current) {
      return;
    }
    pendingRef.current = true;
    setSubmitting(true);
    setConflict(null);
    try {
      await assignIncident.mutateAsync({
        id: incident.id,
        payload: { assignedTo: nextId, version },
      });
      toast.success(nextId === null ? 'Incident unassigned.' : 'Incident assignment updated.');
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

  function handleSubmit() {
    if (unchanged || targetReason || submitting) {
      return;
    }
    submit(selected, incident.version);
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
        const freshAssignee = toIdString(fresh.assignedTo);
        if (freshAssignee === selected) {
          setConflict({
            type: CONFLICT_TYPES.EXISTING_ASSIGNMENT,
            message:
              selected === null
                ? 'The latest version is already unassigned.'
                : 'The latest version is already assigned to this engineer.',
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
    if (!latest || submitting || selected === toIdString(latest.assignedTo)) {
      return;
    }
    submit(selected, latest.version);
  }

  const stale = conflict?.type === CONFLICT_TYPES.STALE_VERSION;
  const latestUnchanged = latest && selected === toIdString(latest.assignedTo);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Change assignment"
      description={`${incident.incidentNumber} · ${incident.title}`}
      preventClose={submitting}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || unchanged || Boolean(targetReason) || stale}
            aria-busy={submitting}
          >
            {submitting ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <UserPlus aria-hidden="true" />
            )}
            {submitting
              ? 'Saving…'
              : selected === null
                ? 'Unassign incident'
                : currentAssigneeId
                  ? 'Reassign incident'
                  : 'Assign incident'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 rounded-lg border border-border bg-surface/60 p-3">
          {incident.assignedTo ? (
            <>
              <UserAvatar name={incident.assignedTo.name} />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Current assignee</p>
                <p className="truncate text-sm font-medium">{incident.assignedTo.name}</p>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">This incident is unassigned.</p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {capabilities.canAssignSelf && selected !== toIdString(user?.id) ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelected(toIdString(user?.id))}
              disabled={submitting || stale}
            >
              <UserPlus aria-hidden="true" />
              Assign to me
            </Button>
          ) : null}
          {capabilities.canUnassignSelf && selected !== null ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelected(null)}
              disabled={submitting || stale}
            >
              <UserMinus aria-hidden="true" />
              Unassign myself
            </Button>
          ) : null}
        </div>

        <EngineerSelector
          id="assign-engineer-selector"
          value={selected}
          onChange={(nextId) => {
            setSelected(nextId);
            setLatest(null);
            if (!stale) {
              setConflict(null);
            }
          }}
          allowUnassign={allowUnassign}
          unassignLabel={capabilities.canUnassignAny ? 'Unassigned' : 'Unassign myself'}
          currentAssigneeId={currentAssigneeId}
          disabled={submitting || stale}
        />

        {targetReason && !unchanged ? (
          <p className="text-xs text-muted-foreground">{targetReason}</p>
        ) : null}

        {conflict ? (
          <ConflictPanel
            conflict={conflict}
            onLoadLatest={stale ? handleLoadLatest : undefined}
            loadingLatest={loadingLatest}
          />
        ) : null}

        {stale && latest ? (
          <div className="rounded-lg border border-border bg-surface/60 p-3 text-sm">
            <p className="font-medium">Confirm resubmission on the latest version</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Latest version is {latest.version}. Current assignee on the server:{' '}
              <span className="font-medium text-foreground">
                {latest.assignedTo?.name || 'Unassigned'}
              </span>
              . Your choice:{' '}
              <span className="font-medium text-foreground">
                {selected === null
                  ? 'Unassign'
                  : selected === toIdString(user?.id)
                    ? 'You (assign to me)'
                    : 'Selected engineer'}
              </span>
              .
            </p>
            <Button
              type="button"
              size="sm"
              className="mt-2.5"
              onClick={handleConfirmResubmit}
              disabled={submitting || Boolean(latestUnchanged)}
            >
              Confirm and submit
            </Button>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
