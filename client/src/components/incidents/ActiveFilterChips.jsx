import { X } from 'lucide-react';

/**
 * Removable chips for active incident list filters. Removing a chip uses the
 * same URL update handler as the filter controls.
 */
export default function ActiveFilterChips({ chips, onRemove }) {
  if (!Array.isArray(chips) || chips.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
      <span className="mr-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        Active:
      </span>
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex items-center gap-1 rounded-full border border-border bg-card py-0.5 pr-0.5 pl-2.5 text-xs text-secondary-foreground shadow-[var(--elevation-1)]"
        >
          <span className="max-w-[14rem] truncate">
            <span className="text-muted-foreground">{chip.label}: </span>
            {chip.value}
          </span>
          <button
            type="button"
            onClick={() => onRemove(chip.key)}
            aria-label={`Remove ${chip.label} filter`}
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-5"
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        </span>
      ))}
    </div>
  );
}
