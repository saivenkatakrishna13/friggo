import { useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Eye, Loader2, Plus } from 'lucide-react';
import { useAuth } from '@/auth/useAuth';
import CategoryBadge from '@/components/common/CategoryBadge';
import PriorityBadge from '@/components/common/PriorityBadge';
import StatusBadge from '@/components/common/StatusBadge';
import UserAvatar from '@/components/common/UserAvatar';
import EngineerSelector from '@/components/incidents/EngineerSelector';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/input';
import { useCreateIncident } from '@/hooks/useIncidents';
import { useEngineers } from '@/hooks/useEngineers';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  CATEGORY_LABELS,
  DEFAULT_INCIDENT_PRIORITY,
  INCIDENT_CATEGORIES,
  INCIDENT_LIMITS,
  INCIDENT_PRIORITIES,
  PRIORITY_LABELS,
} from '@/utils/constants';
import { buildEngineerLabels } from '@/utils/engineers';
import { getErrorMessage } from '@/utils/errors';
import { getSafeReturnPath, validateIncidentForm } from '@/utils/validation';

const INITIAL_VALUES = {
  title: '',
  description: '',
  category: '',
  affectedService: '',
  priority: DEFAULT_INCIDENT_PRIORITY,
  assignedTo: '',
};

const FORM_FIELDS = [
  'title',
  'description',
  'category',
  'affectedService',
  'priority',
  'assignedTo',
];

function getBackLabel(path) {
  if (path.startsWith('/incidents')) {
    return 'Back to incidents';
  }
  if (path.startsWith('/dashboard')) {
    return 'Back to dashboard';
  }
  return 'Back';
}

function DraftPreview({ values, assigneeLabel }) {
  const title = values.title.trim();
  const description = values.description.trim();
  const service = values.affectedService.trim();
  const category = values.category;

  return (
    <aside
      className="surface-raised rounded-xl border border-border bg-card lg:sticky lg:top-20"
      aria-label="Incident preview"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <Eye className="size-3.5 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Live preview</h2>
        </div>
        <span className="rounded-md border border-border bg-background px-2 py-0.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
          Not saved
        </span>
      </div>

      <div className="space-y-3.5 p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mono-id rounded border border-border/70 bg-background/60 px-1.5 py-0.5 text-muted-foreground">
            New record
          </span>
          <StatusBadge status="reported" />
          <PriorityBadge priority={values.priority} showDescriptor />
        </div>

        <div>
          {title ? (
            <p className="text-base leading-snug font-semibold break-words text-foreground">
              {title}
            </p>
          ) : (
            <p className="text-base leading-snug font-medium text-muted-foreground/80">
              Incident title appears here
            </p>
          )}
        </div>

        <p className="text-xs leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
          {description || 'The description you write will be shown here for review before saving.'}
        </p>

        <dl className="grid gap-2.5 border-t border-border pt-3.5 text-xs">
          <div className="flex items-start justify-between gap-3">
            <dt className="text-muted-foreground">Affected service</dt>
            <dd
              className={
                service
                  ? 'min-w-0 truncate text-right font-medium text-secondary-foreground'
                  : 'text-muted-foreground/80'
              }
            >
              {service || 'Not set'}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="text-muted-foreground">Category</dt>
            <dd>
              {category ? (
                <CategoryBadge category={category} />
              ) : (
                <span className="text-muted-foreground/80">Not set</span>
              )}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="text-muted-foreground">Assigned to</dt>
            <dd className="min-w-0 text-right">
              {assigneeLabel ? (
                <span className="inline-flex max-w-[11rem] items-center gap-1.5 font-medium text-secondary-foreground">
                  <UserAvatar name={assigneeLabel} size="sm" className="size-5 text-[9px]" />
                  <span className="truncate">{assigneeLabel}</span>
                </span>
              ) : (
                <span className="text-muted-foreground/80">Unassigned</span>
              )}
            </dd>
          </div>
        </dl>

        <p className="rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
          Preview only. Nothing is saved until you select Create incident.
        </p>
      </div>
    </aside>
  );
}

export default function NewIncidentPage() {
  usePageTitle('New incident');
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const createIncident = useCreateIncident();
  const engineersQuery = useEngineers();

  const rawFrom = location.state?.from;
  const returnPath = getSafeReturnPath(rawFrom, '/incidents');
  const from =
    returnPath === '/incidents/new' || returnPath === location.pathname ? '/incidents' : returnPath;

  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const engineers = useMemo(() => engineersQuery.data ?? [], [engineersQuery.data]);
  const engineerLabels = useMemo(
    () => buildEngineerLabels(engineers, user?.id),
    [engineers, user?.id]
  );

  const assigneeLabel = values.assignedTo
    ? (engineerLabels.get(String(values.assignedTo))?.label ??
      (String(user?.id) === String(values.assignedTo)
        ? `${user?.name ?? 'You'} (You)`
        : 'Assigned engineer'))
    : '';

  function updateField(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) {
        return current;
      }
      const next = { ...current };
      delete next[field];
      return next;
    });
    if (submitError) {
      setSubmitError('');
    }
  }

  function handleBlur(field) {
    const nextErrors = validateIncidentForm(values);
    if (nextErrors[field]) {
      setErrors((current) => ({ ...current, [field]: nextErrors[field] }));
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }

    const nextErrors = validateIncidentForm(values);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setSubmitError('');
      return;
    }

    setSubmitError('');
    submittingRef.current = true;
    setSubmitting(true);

    const payload = {
      title: values.title.trim(),
      description: values.description.trim(),
      category: values.category,
      affectedService: values.affectedService.trim(),
      priority: values.priority,
      assignedTo: values.assignedTo || null,
    };

    try {
      const incident = await createIncident.mutateAsync(payload);

      if (!incident?.id) {
        throw new Error('The server did not return the created incident.');
      }

      navigate(`/incidents/${incident.id}`, {
        replace: true,
        state: { from },
      });
    } catch (error) {
      const fieldErrors = {};
      if (Array.isArray(error?.details)) {
        for (const detail of error.details) {
          if (detail && FORM_FIELDS.includes(detail.field) && detail.message) {
            fieldErrors[detail.field] = detail.message;
          }
        }
      }

      if (Object.keys(fieldErrors).length > 0) {
        setErrors((current) => ({ ...current, ...fieldErrors }));
        setSubmitError('Check the highlighted fields and try again.');
      } else {
        setSubmitError(getErrorMessage(error, 'Incident creation failed. Please try again.'));
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <Link
        to={from}
        className="inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {getBackLabel(from)}
      </Link>

      <div>
        <p className="section-label">New record</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Create incident</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Record the details needed for the team to understand and own the incident. New incidents
          start in the Reported status.
        </p>
      </div>

      {submitError ? (
        <div
          role="alert"
          className="enter-up flex items-start gap-2.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-surface)] p-3 text-sm text-foreground"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-[var(--danger)]" aria-hidden="true" />
          <p className="break-words">{submitError}</p>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="surface-raised space-y-6 rounded-xl border border-border bg-card p-5 sm:p-6"
        >
          <fieldset disabled={submitting} className="space-y-4">
            <legend className="mb-1 text-sm font-semibold">Incident details</legend>

            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="incident-title" className="field-label">
                  Title
                </label>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {values.title.length} / {INCIDENT_LIMITS.TITLE_MAX}
                </span>
              </div>
              <Input
                id="incident-title"
                name="title"
                value={values.title}
                onChange={(event) => updateField('title', event.target.value)}
                onBlur={() => handleBlur('title')}
                placeholder="Short summary of what is happening"
                maxLength={INCIDENT_LIMITS.TITLE_MAX}
                required
                aria-invalid={Boolean(errors.title) || undefined}
                aria-describedby={errors.title ? 'incident-title-error' : 'incident-title-hint'}
              />
              {errors.title ? (
                <p id="incident-title-error" className="mt-1.5 text-xs text-[var(--danger)]">
                  {errors.title}
                </p>
              ) : (
                <p id="incident-title-hint" className="mt-1.5 text-xs text-muted-foreground">
                  Use {INCIDENT_LIMITS.TITLE_MIN}–{INCIDENT_LIMITS.TITLE_MAX} characters.
                </p>
              )}
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="incident-description" className="field-label">
                  Description
                </label>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {values.description.length} / {INCIDENT_LIMITS.DESCRIPTION_MAX}
                </span>
              </div>
              <Textarea
                id="incident-description"
                name="description"
                value={values.description}
                onChange={(event) => updateField('description', event.target.value)}
                onBlur={() => handleBlur('description')}
                placeholder="Describe the impact, symptoms and what has been observed so far."
                maxLength={INCIDENT_LIMITS.DESCRIPTION_MAX}
                rows={8}
                required
                aria-invalid={Boolean(errors.description) || undefined}
                aria-describedby={
                  errors.description ? 'incident-description-error' : 'incident-description-hint'
                }
              />
              {errors.description ? (
                <p id="incident-description-error" className="mt-1.5 text-xs text-[var(--danger)]">
                  {errors.description}
                </p>
              ) : (
                <p id="incident-description-hint" className="mt-1.5 text-xs text-muted-foreground">
                  Use {INCIDENT_LIMITS.DESCRIPTION_MIN}–{INCIDENT_LIMITS.DESCRIPTION_MAX}{' '}
                  characters. Line breaks are preserved.
                </p>
              )}
            </div>
          </fieldset>

          <fieldset disabled={submitting} className="space-y-4 border-t border-border pt-5">
            <legend className="mb-1 text-sm font-semibold">Impact and classification</legend>

            <div>
              <label htmlFor="incident-service" className="field-label">
                Affected service
              </label>
              <Input
                id="incident-service"
                name="affectedService"
                value={values.affectedService}
                onChange={(event) => updateField('affectedService', event.target.value)}
                onBlur={() => handleBlur('affectedService')}
                placeholder="For example: Payments API"
                maxLength={INCIDENT_LIMITS.AFFECTED_SERVICE_MAX}
                required
                aria-invalid={Boolean(errors.affectedService) || undefined}
                aria-describedby={errors.affectedService ? 'incident-service-error' : undefined}
              />
              {errors.affectedService ? (
                <p id="incident-service-error" className="mt-1.5 text-xs text-[var(--danger)]">
                  {errors.affectedService}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="incident-category" className="field-label">
                  Category
                </label>
                <Select
                  id="incident-category"
                  name="category"
                  value={values.category}
                  onChange={(event) => updateField('category', event.target.value)}
                  onBlur={() => handleBlur('category')}
                  required
                  aria-invalid={Boolean(errors.category) || undefined}
                  aria-describedby={errors.category ? 'incident-category-error' : undefined}
                >
                  <option value="">Select a category</option>
                  {INCIDENT_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {CATEGORY_LABELS[category]}
                    </option>
                  ))}
                </Select>
                {errors.category ? (
                  <p id="incident-category-error" className="mt-1.5 text-xs text-[var(--danger)]">
                    {errors.category}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="incident-priority" className="field-label">
                  Priority
                </label>
                <Select
                  id="incident-priority"
                  name="priority"
                  value={values.priority}
                  onChange={(event) => updateField('priority', event.target.value)}
                  onBlur={() => handleBlur('priority')}
                  required
                  aria-invalid={Boolean(errors.priority) || undefined}
                  aria-describedby={errors.priority ? 'incident-priority-error' : undefined}
                >
                  {INCIDENT_PRIORITIES.map((priority) => (
                    <option key={priority} value={priority}>
                      {priority} · {PRIORITY_LABELS[priority]}
                    </option>
                  ))}
                </Select>
                {errors.priority ? (
                  <p id="incident-priority-error" className="mt-1.5 text-xs text-[var(--danger)]">
                    {errors.priority}
                  </p>
                ) : (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Default priority is {DEFAULT_INCIDENT_PRIORITY} ·{' '}
                    {PRIORITY_LABELS[DEFAULT_INCIDENT_PRIORITY]}.
                  </p>
                )}
              </div>
            </div>
          </fieldset>

          <fieldset disabled={submitting} className="space-y-3 border-t border-border pt-5">
            <legend className="mb-1 text-sm font-semibold">Ownership</legend>
            <label htmlFor="incident-assignee" className="field-label">
              Assign to engineer{' '}
              <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <EngineerSelector
              id="incident-assignee"
              label="Assignee"
              value={values.assignedTo || null}
              onChange={(nextId) => updateField('assignedTo', nextId ?? '')}
              allowUnassign
              unassignLabel="Unassigned"
              disabled={submitting}
            />
            {errors.assignedTo ? (
              <p id="incident-assignee-error" className="mt-1.5 text-xs text-[var(--danger)]">
                {errors.assignedTo}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Search active engineers by name. You can leave the incident unassigned and claim it
                later.
              </p>
            )}
          </fieldset>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => navigate(from)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} aria-busy={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  Creating incident…
                </>
              ) : (
                <>
                  <Plus aria-hidden="true" />
                  Create incident
                </>
              )}
            </Button>
          </div>
        </form>

        <DraftPreview values={values} assigneeLabel={assigneeLabel} />
      </div>
    </div>
  );
}
