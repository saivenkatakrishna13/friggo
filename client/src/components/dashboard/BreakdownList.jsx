import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { formatCount } from '@/utils/format';

export default function BreakdownList({ title, description, rows, total, emptyMessage }) {
  return (
    <section className="surface-raised flex flex-col rounded-xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        </div>
        <span className="mono-id shrink-0 text-muted-foreground tabular-nums">
          {formatCount(total)} total
        </span>
      </div>

      <ul className="mt-4 space-y-2">
        {rows.map((row) => {
          const percent = total > 0 ? Math.round((row.count / total) * 100) : 0;
          const bar = (
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted">
              <span
                className="chart-bar-x block h-full rounded-full"
                style={{
                  width: `${percent}%`,
                  backgroundColor: row.color || 'var(--primary)',
                }}
              />
            </span>
          );
          const content = (
            <>
              <span className="flex min-w-0 items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="min-w-0 truncate">{row.label}</span>
                  {row.to ? (
                    <ArrowUpRight
                      className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  ) : null}
                </span>
                <span className="flex shrink-0 items-baseline gap-2">
                  <span className="text-xs font-semibold tabular-nums">
                    {formatCount(row.count)}
                  </span>
                  <span className="w-8 text-right text-[11px] text-muted-foreground tabular-nums">
                    {percent}%
                  </span>
                </span>
              </span>
              {bar}
            </>
          );

          return (
            <li key={row.key}>
              {row.to ? (
                <Link
                  to={row.to}
                  className="group -m-1.5 block rounded-lg p-1.5 transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  aria-label={`${row.accessibleLabel || title}: ${row.count}. View matching incidents`}
                >
                  {content}
                </Link>
              ) : (
                <div className="p-1.5">{content}</div>
              )}
            </li>
          );
        })}
      </ul>

      {total === 0 ? (
        <p className="mt-4 text-xs text-muted-foreground">
          {emptyMessage || 'No incidents to break down yet.'}
        </p>
      ) : (
        <p className="mt-4 text-[11px] text-muted-foreground">
          Select a row to open the matching incident list.
        </p>
      )}
    </section>
  );
}
