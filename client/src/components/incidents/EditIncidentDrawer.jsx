import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, Save } from 'lucide-react';
import ConflictPanel from '@/components/incidents/ConflictPanel';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import Modal from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/input';
import { useUpdateIncident } from '@/hooks/useIncidents';
import { useToast } from '@/toast/useToast';
import { CATEGORY_LABELS, INCIDENT_CATEGORIES, INCIDENT_LIMITS } from '@/utils/constants';
import { getErrorMessage } from '@/utils/errors';
import { CONFLICT_TYPES, classifyIncidentConflict } from '@/utils/incidentConflicts';
import {
  buildConflictResubmitPayload,
  buildIncidentUpdatePayload,
  getChangedEditableFields,
  getEditableDraft,
  validateEditableDraft,
} from '@/utils/incidentMutations';
import { formatUtcDateTime } from '@/utils/format';

const FIELD_LABELS = {
  title: 'Title',
  description: 'Description',
  category: 'Category',
  affectedService: 'Affected service',
};

function displayValue(field, value) {
  if (field === 'category') {
    return CATEGORY_LABELS[value] ?? value ?? '—';
  }
  return value || '—';
}

export default function EditIncidentDrawer({ open, incident, onClose, onFetchLatest }) {
  const updateIncident = useUpdateIncident();
  const { toast } = useToast();
  const [baseIncident, setBaseIncident] = useState(null);
  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [conflict, setConflict] = useState(null);
  const [latest, setLatest] = useState(null);
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const submittingRef = useRef(false);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (open && incident && !initializedRef.current) {
      initializedRef.current = true;
      setBaseIncident(incident);
      setDraft(getEditableDraft(incident));
      setErrors({});
      setSubmitError('');
      setConflict(null);
      setLatest(null);
      setSubmitting(false);
    }
    if (!open) {
      initializedRef.current = false;
    }
  }, [open, incident]);

  const effectiveBase = baseIncident ?? incident;
  const effectiveDraft = draft ?? (incident ? getEditableDraft(incident) : null);

  const changedFields = useMemo(
    () =>
      effectiveBase && effectiveDraft
        ? getChangedEditableFields(effectiveBase, effectiveDraft)
        : [],
    [effectiveBase, effectiveDraft]
  );

  const dirty = changedFields.length > 0;
  const stale = conflict?.type === CONFLICT_TYPES.STALE_VERSION;

  if (!incident || !effectiveDraft) {
    return null;
  }

  function updateField(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) {
        return current;
      }
      const next = { ...current };
      delete next[field];
      return next;
    });
    setSubmitError('');
  }

  function requestClose() {
    if (submitting) {
      return;
    }
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    onClose?.();
  }

  function discardAndClose() {
    setDiscardOpen(false);
    setConflict(null);
    setLatest(null);
    onClose?.();
  }

  function applyServerErrors(error) {
    const fieldErrors = {};
    if (Array.isArray(error?.details)) {
      for (const detail of error.details) {
        if (detail && OBJECT_FIELDS.includes(detail.field) && detail.message) {
          fieldErrors[detail.field] = detail.message;
        }
      }
    }
    return fieldErrors;
  }

  async function sendUpdate(payload) {
    if (submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError('');
    setConflict(null);
    try {
      await updateIncident.mutateAsync({ id: incident.id, payload });
      toast.success('Incident details saved.');
      setDiscardOpen(false);
      onClose?.();
    } catch (error) {
      const classified = classifyIncidentConflict(error);
      if (classified.type === CONFLICT_TYPES.STALE_VERSION) {
        setConflict(classified);
        setLatest(null);
      } else {
        const fieldErrors = applyServerErrors(error);
        if (Object.keys(fieldErrors).length > 0) {
          setErrors((current) => ({ ...current, ...fieldErrors }));
        }
        setConflict({
          type: classified.type,
          message: getErrorMessage(error, 'The incident could not be saved. Please try again.'),
        });
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current || stale) {
      return;
    }
    const nextErrors = validateEditableDraft(effectiveDraft);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setSubmitError('Check the highlighted fields and try again.');
      return;
    }
    if (changedFields.length === 0) {
      return;
    }
    const payload = buildIncidentUpdatePayload({
      draft: effectiveDraft,
      changedFields,
      version: effectiveBase.version,
    });
    sendUpdate(payload);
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
        if (fresh.status === 'resolved') {
          setConflict({
            type: CONFLICT_TYPES.RESOLVED_RESTRICTION,
            message:
              'The latest version is resolved. Reopen the incident before editing its details.',
          });
        }
      } else {
        setConflict({ type: 'other', message: 'The latest incident could not be loaded.' });
      }
    } finally {
      setLoadingLatest(false);
    }
  }

  const resubmit = latest
    ? buildConflictResubmitPayload({
        draft: effectiveDraft,
        changedFields,
        latest,
      })
    : null;

  function handleConfirmResubmit() {
    if (!latest || !resubmit || submittingRef.current) {
      return;
    }
    if (latest.status === 'resolved') {
      return;
    }
    if (resubmit.fields.length === 0) {
      return;
    }
    sendUpdate(resubmit.payload);
  }

  return (
    <>
      <Modal
        open={open}
        onClose={requestClose}
        variant="drawer"
        title="Edit incident"
        description={`${incident.incidentNumber} · Version ${effectiveBase?.version}`}
        preventClose={submitting}
        footer={
          <>
            <Button type="button" variant="outline" onClick={requestClose} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="edit-incident-form"
              disabled={submitting || !dirty || stale}
              aria-busy={submitting}
            >
              {submitting ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Save aria-hidden="true" />
              )}
              {submitting ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        }
      >
        <form id="edit-incident-form" onSubmit={handleSubmit} noValidate className="space-y-4">
          {submitError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-surface)] p-3 text-sm"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0 text-[var(--danger)]"
                aria-hidden="true"
              />
              <p className="break-words">{submitError}</p>
            </div>
          ) : null}

          {conflict ? (
            <ConflictPanel
              conflict={conflict}
              onLoadLatest={stale ? handleLoadLatest : undefined}
              loadingLatest={loadingLatest}
            />
          ) : null}

          {latest && resubmit ? (
            <div className="space-y-2.5 rounded-lg border border-border bg-surface/60 p-3">
              <p className="text-sm font-semibold">Review changes against the latest version</p>
              <p className="text-xs text-muted-foreground">
                Latest version {latest.version}, updated {formatUtcDateTime(latest.updatedAt)}. Your
                input is kept. Nothing is sent until you confirm.
              </p>
              <ul className="space-y-2 text-xs">
                {changedFields.map((field) => (
                  <li key={field} className="rounded-md border border-border bg-background/60 p-2">
                    <p className="font-medium text-foreground">{FIELD_LABELS[field]}</p>
                    <p className="mt-1 break-words text-muted-foreground">
                      Latest: {displayValue(field, latest[field])}
                    </p>
                    <p className="mt-0.5 break-words text-foreground">
                      Your change: {displayValue(field, effectiveDraft[field])}
                    </p>
                    {resubmit.fields.includes(field) ? (
                      <p className="mt-1 inline-flex items-center gap-1 text-[var(--success)]">
                        <Check className="size-3" aria-hidden="true" />
                        Will be submitted
                      </p>
                    ) : (
                      <p className="mt-1 text-muted-foreground">
                        Same as latest. No longer needs submission.
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <Button
                type="button"
                size="sm"
                onClick={handleConfirmResubmit}
                disabled={
                  submitting || resubmit.fields.length === 0 || latest.status === 'resolved'
                }
              >
                {submitting ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                {resubmit.fields.length === 0
                  ? 'No differences left to submit'
                  : `Confirm and submit ${resubmit.fields.length} changed field${resubmit.fields.length === 1 ? '' : 's'}`}
              </Button>
            </div>
          ) : null}

          <fieldset disabled={submitting} className="space-y-4">
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="edit-title" className="field-label">
                  Title
                </label>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {effectiveDraft.title.length} / {INCIDENT_LIMITS.TITLE_MAX}
                </span>
              </div>
              <Input
                id="edit-title"
                data-autofocus
                value={effectiveDraft.title}
                onChange={(event) => updateField('title', event.target.value)}
                maxLength={INCIDENT_LIMITS.TITLE_MAX}
                aria-invalid={Boolean(errors.title) || undefined}
                aria-describedby={errors.title ? 'edit-title-error' : undefined}
              />
              {errors.title ? (
                <p id="edit-title-error" className="mt-1.5 text-xs text-[var(--danger)]">
                  {errors.title}
                </p>
              ) : null}
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="edit-description" className="field-label">
                  Description
                </label>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {effectiveDraft.description.length} / {INCIDENT_LIMITS.DESCRIPTION_MAX}
                </span>
              </div>
              <Textarea
                id="edit-description"
                value={effectiveDraft.description}
                onChange={(event) => updateField('description', event.target.value)}
                rows={8}
                maxLength={INCIDENT_LIMITS.DESCRIPTION_MAX}
                aria-invalid={Boolean(errors.description) || undefined}
                aria-describedby={errors.description ? 'edit-description-error' : undefined}
              />
              {errors.description ? (
                <p id="edit-description-error" className="mt-1.5 text-xs text-[var(--danger)]">
                  {errors.description}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-category" className="field-label">
                  Category
                </label>
                <Select
                  id="edit-category"
                  value={effectiveDraft.category}
                  onChange={(event) => updateField('category', event.target.value)}
                  aria-invalid={Boolean(errors.category) || undefined}
                  aria-describedby={errors.category ? 'edit-category-error' : undefined}
                >
                  <option value="">Select a category</option>
                  {INCIDENT_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {CATEGORY_LABELS[category]}
                    </option>
                  ))}
                </Select>
                {errors.category ? (
                  <p id="edit-category-error" className="mt-1.5 text-xs text-[var(--danger)]">
                    {errors.category}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="edit-service" className="field-label">
                  Affected service
                </label>
                <Input
                  id="edit-service"
                  value={effectiveDraft.affectedService}
                  onChange={(event) => updateField('affectedService', event.target.value)}
                  maxLength={INCIDENT_LIMITS.AFFECTED_SERVICE_MAX}
                  aria-invalid={Boolean(errors.affectedService) || undefined}
                  aria-describedby={errors.affectedService ? 'edit-service-error' : undefined}
                />
                {errors.affectedService ? (
                  <p id="edit-service-error" className="mt-1.5 text-xs text-[var(--danger)]">
                    {errors.affectedService}
                  </p>
                ) : null}
              </div>
            </div>
          </fieldset>

          <p className="text-xs text-muted-foreground">
            {dirty
              ? `${changedFields.length} changed field${changedFields.length === 1 ? '' : 's'} will be sent.`
              : 'No changes yet. Edit a field to enable saving.'}
          </p>
        </form>
      </Modal>

      <ConfirmDialog
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        onConfirm={discardAndClose}
        title="Discard unsaved changes?"
        description="Your edits will be lost if you close this drawer."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        destructive
      />
    </>
  );
}

const OBJECT_FIELDS = ['title', 'description', 'category', 'affectedService'];
