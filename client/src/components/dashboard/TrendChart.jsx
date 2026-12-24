import { useId, useState } from 'react';
import { formatUtcLongDate, formatUtcShortDate } from '@/utils/format';

const WIDTH = 640;
const HEIGHT = 236;
const PADDING = { top: 22, right: 14, bottom: 36, left: 34 };

function toCount(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? Math.trunc(numeric) : 0;
}

export default function TrendChart({ data }) {
  const titleId = useId();
  const gradientBase = titleId.replace(/[^a-zA-Z0-9_-]/g, '');
  const [activeIndex, setActiveIndex] = useState(null);
  const days = Array.isArray(data) ? data : [];

  if (days.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">No trend data is available.</p>
    );
  }

  const normalized = days.map((day) => ({
    date: day.date,
    created: toCount(day.created),
    resolved: toCount(day.resolved),
  }));

  const maxValue = Math.max(1, ...normalized.map((day) => Math.max(day.created, day.resolved)));
  const tickStep = Math.max(1, Math.ceil(maxValue / 4));
  const yMax = tickStep * 4;
  const ticks = [0, tickStep, tickStep * 2, tickStep * 3, tickStep * 4];

  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;
  const baselineY = PADDING.top + plotHeight;
  const columnWidth = plotWidth / normalized.length;
  const barWidth = Math.min(18, Math.max(8, columnWidth * 0.22));

  const activeDay = activeIndex !== null ? normalized[activeIndex] : null;
  const activeCenterX = activeIndex !== null ? PADDING.left + columnWidth * (activeIndex + 0.5) : 0;
  const tooltipLeft = (activeCenterX / WIDTH) * 100;
  const activeColumnX = activeIndex !== null ? PADDING.left + columnWidth * activeIndex : 0;
  const allZero = normalized.every((day) => day.created === 0 && day.resolved === 0);

  return (
    <div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-auto w-full overflow-visible"
          role="group"
          aria-labelledby={titleId}
          data-active={activeIndex !== null ? 'true' : undefined}
        >
          <title id={titleId}>Seven-day UTC created and resolved incident trend</title>
          <defs>
            <linearGradient id={`${gradientBase}-created`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-created)" stopOpacity="0.95" />
              <stop offset="100%" stopColor="var(--chart-created)" stopOpacity="0.55" />
            </linearGradient>
            <linearGradient id={`${gradientBase}-resolved`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-resolved)" stopOpacity="0.95" />
              <stop offset="100%" stopColor="var(--chart-resolved)" stopOpacity="0.55" />
            </linearGradient>
          </defs>

          {ticks.map((tick) => {
            const y = baselineY - (tick / yMax) * plotHeight;
            return (
              <g key={tick}>
                <line
                  x1={PADDING.left}
                  y1={y}
                  x2={WIDTH - PADDING.right}
                  y2={y}
                  stroke="var(--chart-grid)"
                  strokeWidth="1"
                  strokeDasharray={tick === 0 ? undefined : '3 5'}
                />
                <text
                  x={PADDING.left - 8}
                  y={y}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fill="var(--muted-foreground)"
                  fontSize="11"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {activeIndex !== null ? (
            <rect
              x={activeColumnX + 2}
              y={PADDING.top}
              width={Math.max(1, columnWidth - 4)}
              height={plotHeight}
              rx="6"
              fill="var(--accent)"
              opacity="0.65"
            />
          ) : null}

          {normalized.map((day, index) => {
            const centerX = PADDING.left + columnWidth * (index + 0.5);
            const createdHeight = (day.created / yMax) * plotHeight;
            const resolvedHeight = (day.resolved / yMax) * plotHeight;
            const isActive = activeIndex === index;
            const columnX = PADDING.left + columnWidth * index;

            return (
              <g
                key={day.date}
                role="group"
                tabIndex={0}
                aria-label={`${formatUtcLongDate(day.date)} UTC: ${day.created} created, ${day.resolved} resolved`}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseLeave={() => setActiveIndex(null)}
                onFocus={() => setActiveIndex(index)}
                onBlur={() => setActiveIndex(null)}
                onPointerDown={() => setActiveIndex(index)}
                data-active={isActive ? 'true' : undefined}
                className="chart-column cursor-pointer outline-none"
              >
                <rect
                  x={columnX}
                  y={PADDING.top}
                  width={columnWidth}
                  height={plotHeight}
                  fill="none"
                  pointerEvents="all"
                />

                {isActive ? (
                  <rect
                    x={columnX + 3}
                    y={PADDING.top}
                    width={Math.max(1, columnWidth - 6)}
                    height={plotHeight}
                    rx="6"
                    fill="none"
                    stroke="var(--ring)"
                    strokeOpacity="0.45"
                    strokeWidth="1"
                  />
                ) : null}

                {createdHeight > 0 ? (
                  <rect
                    className="chart-bar"
                    x={centerX - barWidth - 2}
                    y={baselineY - createdHeight}
                    width={barWidth}
                    height={createdHeight}
                    rx={Math.min(4, barWidth / 2)}
                    fill={`url(#${gradientBase}-created)`}
                    style={{ animationDelay: `${index * 45}ms` }}
                  />
                ) : null}

                {resolvedHeight > 0 ? (
                  <rect
                    className="chart-bar"
                    x={centerX + 2}
                    y={baselineY - resolvedHeight}
                    width={barWidth}
                    height={resolvedHeight}
                    rx={Math.min(4, barWidth / 2)}
                    fill={`url(#${gradientBase}-resolved)`}
                    style={{ animationDelay: `${index * 45 + 25}ms` }}
                  />
                ) : null}

                {isActive && (day.created > 0 || day.resolved > 0) ? (
                  <circle
                    cx={centerX}
                    cy={baselineY}
                    r="3"
                    fill="var(--primary)"
                    aria-hidden="true"
                  />
                ) : null}

                <text
                  x={centerX}
                  y={baselineY + 20}
                  textAnchor="middle"
                  fill={isActive ? 'var(--foreground)' : 'var(--muted-foreground)'}
                  fontSize="11"
                >
                  {formatUtcShortDate(day.date)}
                </text>
              </g>
            );
          })}
        </svg>

        {activeDay ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-2 z-10 left-[var(--tip-left)] w-44 -translate-x-1/2 rounded-lg border border-border bg-popover p-2.5 text-xs shadow-lg max-sm:right-0 max-sm:left-auto max-sm:w-40 max-sm:translate-x-0"
            style={{ '--tip-left': `clamp(5.5rem, ${tooltipLeft}%, calc(100% - 5.5rem))` }}
          >
            <p className="font-medium text-foreground">{formatUtcLongDate(activeDay.date)}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">UTC day</p>
            <div className="mt-2 space-y-1.5">
              <p className="flex items-center justify-between gap-5">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <span
                    className="size-2 rounded-full bg-[var(--chart-created)]"
                    aria-hidden="true"
                  />
                  Created
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  {activeDay.created}
                </span>
              </p>
              <p className="flex items-center justify-between gap-5">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <span
                    className="size-2 rounded-full bg-[var(--chart-resolved)]"
                    aria-hidden="true"
                  />
                  Resolved
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  {activeDay.resolved}
                </span>
              </p>
            </div>
          </div>
        ) : null}
      </div>

      <ul className="sr-only" aria-label="Seven-day trend values">
        {normalized.map((day) => (
          <li key={day.date}>
            {formatUtcLongDate(day.date)} UTC: {day.created} created, {day.resolved} resolved
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <ul
          className="flex items-center gap-4 text-xs text-muted-foreground"
          aria-label="Chart legend"
        >
          <li className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[var(--chart-created)]" aria-hidden="true" />
            Created
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[var(--chart-resolved)]" aria-hidden="true" />
            Resolved
          </li>
        </ul>
        <span className="text-[11px] text-muted-foreground">
          Seven UTC days. Hover or focus a day to see its values.
        </span>
      </div>

      {allZero ? (
        <p className="mt-2 text-xs text-muted-foreground">
          No incidents were created or resolved in the last seven days. All seven days are zero.
        </p>
      ) : null}

      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        Reopened incidents leave the resolved count until your team resolves them again.
      </p>
    </div>
  );
}
