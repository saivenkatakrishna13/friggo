import { useMemo } from 'react';
import { Filter, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '@/auth/useAuth';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import {
  CATEGORY_LABELS,
  INCIDENT_CATEGORIES,
  INCIDENT_PRIORITIES,
  INCIDENT_STATUSES,
  LIST_ORDER_LABELS,
  LIST_SORT_FIELDS,
  LIST_SORT_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from '@/utils/constants';
import { buildEngineerLabels } from '@/utils/engineers';

export default function IncidentFilters({
  values,
  dateErrors,
  engineers,
  engineersLoading = false,
  engineersError = null,
  onRetryEngineers,
  onSearchChange,
  onFilterChange,
  onDateChange,
  onSortChange,
  onClearFilters,
  hasActiveFilters,
}) {
  const { user } = useAuth();
  const engineerLabels = useMemo(
    () => buildEngineerLabels(engineers, user?.id),
    [engineers, user?.id]
  );

  function engineerLabel(engineer) {
    return engineerLabels.get(String(engineer.id))?.label ?? engineer.name;
  }

  return (
    <section
      className="surface-raised rounded-xl border border-border bg-card p-4 sm:p-5"
      aria-label="Incident filters"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-accent text-primary">
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-semibold">Filters</h2>
          {hasActiveFilters ? (
            <span className="rounded-md border border-primary/30 bg-accent px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-primary uppercase">
              Active
            </span>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClearFilters}
          disabled={!hasActiveFilters}
        >
          <RotateCcw aria-hidden="true" />
          Clear filters
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-x-3 gap-y-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="sm:col-span-2 xl:col-span-2">
          <label htmlFor="incident-search" className="field-label">
            Search
          </label>
          <div className="group relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary"
              aria-hidden="true"
            />
            <Input
              id="incident-search"
              type="search"
              value={values.search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search number, title, description or service"
              maxLength={100}
              className="h-11 pl-9 text-sm shadow-[var(--elevation-1)] sm:h-10"
            />
          </div>
        </div>

        <div>
          <label htmlFor="incident-filter-status" className="field-label">
            Status
          </label>
          <Select
            id="incident-filter-status"
            value={values.status}
            onChange={(event) => onFilterChange('status', event.target.value)}
          >
            <option value="">All statuses</option>
            {INCIDENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label htmlFor="incident-filter-priority" className="field-label">
            Priority
          </label>
          <Select
            id="incident-filter-priority"
            value={values.priority}
            onChange={(event) => onFilterChange('priority', event.target.value)}
          >
            <option value="">All priorities</option>
            {INCIDENT_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {priority} · {PRIORITY_LABELS[priority]}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label htmlFor="incident-filter-category" className="field-label">
            Category
          </label>
          <Select
            id="incident-filter-category"
            value={values.category}
            onChange={(event) => onFilterChange('category', event.target.value)}
          >
            <option value="">All categories</option>
            {INCIDENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label htmlFor="incident-filter-assigned" className="field-label">
            Assigned to
          </label>
          <Select
            id="incident-filter-assigned"
            value={values.assignedTo}
            onChange={(event) => onFilterChange('assignedTo', event.target.value)}
          >
            <option value="">Anyone</option>
            <option value="me">Assigned to me</option>
            <option value="unassigned">Unassigned</option>
            {engineers.map((engineer) => (
              <option key={engineer.id} value={engineer.id}>
                {engineerLabel(engineer)}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label htmlFor="incident-filter-reported" className="field-label">
            Reported by
          </label>
          <Select
            id="incident-filter-reported"
            value={values.reportedBy}
            onChange={(event) => onFilterChange('reportedBy', event.target.value)}
          >
            <option value="">Anyone</option>
            <option value="me">Reported by me</option>
            {engineers.map((engineer) => (
              <option key={engineer.id} value={engineer.id}>
                {engineerLabel(engineer)}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label htmlFor="incident-filter-sort" className="field-label">
            Sort by
          </label>
          <Select
            id="incident-filter-sort"
            value={values.sortBy}
            onChange={(event) => onSortChange('sortBy', event.target.value)}
          >
            {LIST_SORT_FIELDS.map((field) => (
              <option key={field} value={field}>
                {LIST_SORT_LABELS[field]}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label htmlFor="incident-filter-order" className="field-label">
            Order
          </label>
          <Select
            id="incident-filter-order"
            value={values.order}
            onChange={(event) => onSortChange('order', event.target.value)}
          >
            {Object.entries(LIST_ORDER_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label htmlFor="incident-filter-from" className="field-label">
            From (UTC)
          </label>
          <Input
            id="incident-filter-from"
            type="date"
            value={values.from}
            onChange={(event) => onDateChange('from', event.target.value)}
            aria-invalid={Boolean(dateErrors.from) || undefined}
            aria-describedby={dateErrors.from ? 'incident-filter-from-error' : undefined}
          />
          {dateErrors.from ? (
            <p id="incident-filter-from-error" className="mt-1 text-xs text-[var(--danger)]">
              {dateErrors.from}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="incident-filter-to" className="field-label">
            To (UTC)
          </label>
          <Input
            id="incident-filter-to"
            type="date"
            value={values.to}
            onChange={(event) => onDateChange('to', event.target.value)}
            aria-invalid={Boolean(dateErrors.to) || undefined}
            aria-describedby={dateErrors.to ? 'incident-filter-to-error' : undefined}
          />
          {dateErrors.to ? (
            <p id="incident-filter-to-error" className="mt-1 text-xs text-[var(--danger)]">
              {dateErrors.to}
            </p>
          ) : null}
        </div>
      </div>

      {engineersError ? (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Engineer options could not be loaded.</span>
          {onRetryEngineers ? (
            <button
              type="button"
              onClick={onRetryEngineers}
              className="cursor-pointer rounded-md font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Retry
            </button>
          ) : null}
        </p>
      ) : null}

      {engineersLoading ? (
        <p className="mt-3 text-xs text-muted-foreground" role="status">
          Loading engineer options…
        </p>
      ) : null}

      <div className="mt-3.5 flex items-start gap-2 border-t border-border/70 pt-3 text-[11px] leading-relaxed text-muted-foreground">
        <Filter className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
        <p>
          Dates use UTC calendar days. The start date is included and the end date covers the whole
          day.
        </p>
      </div>
    </section>
  );
}
