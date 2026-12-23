import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Loader2, Plus } from 'lucide-react';
import ErrorState from '@/components/common/ErrorState';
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

export default function NewIncidentPage() {
  usePageTitle('New incident');
  const navigate = useNavigate();
  const location = useLocation();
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

  const engineers = engineersQuery.data ?? [];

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
    <div className="mx-auto w-full max-w-3xl space-y-4">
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
        <p className="mt-1 text-sm text-muted-foreground">
          Record the details needed for the team to understand and own the incident. New incidents
          start in the Reported status.
        </p>
      </div>

      {submitError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-surface)] p-3 text-sm text-foreground"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-[var(--danger)]" aria-hidden="true" />
          <p className="break-words">{submitError}</p>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-5 rounded-xl border border-border bg-card p-5 sm:p-6"
      >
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
            disabled={submitting}
            required
            aria-invalid={Boolean(errors.title) || undefined}
            aria-describedby={errors.title ? 'incident-title-error' : undefined}
          />
          {errors.title ? (
            <p id="incident-title-error" className="mt-1.5 text-xs text-[var(--danger)]">
              {errors.title}
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-muted-foreground">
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
            rows={7}
            disabled={submitting}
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
              Use {INCIDENT_LIMITS.DESCRIPTION_MIN}–{INCIDENT_LIMITS.DESCRIPTION_MAX} characters.
              Line breaks are preserved.
            </p>
          )}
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
              disabled={submitting}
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
              disabled={submitting}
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
              disabled={submitting}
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

          <div>
            <label htmlFor="incident-assignee" className="field-label">
              Assign to engineer{' '}
              <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Select
              id="incident-assignee"
              name="assignedTo"
              value={values.assignedTo}
              onChange={(event) => updateField('assignedTo', event.target.value)}
              disabled={submitting || engineersQuery.isPending}
              aria-invalid={Boolean(errors.assignedTo) || undefined}
              aria-describedby={errors.assignedTo ? 'incident-assignee-error' : undefined}
            >
              <option value="">
                {engineersQuery.isPending ? 'Loading engineers…' : 'Unassigned'}
              </option>
              {engineers.map((engineer) => (
                <option key={engineer.id} value={engineer.id}>
                  {engineer.name}
                </option>
              ))}
            </Select>
            {errors.assignedTo ? (
              <p id="incident-assignee-error" className="mt-1.5 text-xs text-[var(--danger)]">
                {errors.assignedTo}
              </p>
            ) : null}
          </div>
        </div>

        {engineersQuery.isError ? (
          <ErrorState
            error={engineersQuery.error}
            title="Engineer choices could not be loaded"
            message="You can still create the incident unassigned, or retry loading active engineers."
            onRetry={() => engineersQuery.refetch()}
            retryLabel="Retry"
            compact
          />
        ) : null}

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
    </div>
  );
}
