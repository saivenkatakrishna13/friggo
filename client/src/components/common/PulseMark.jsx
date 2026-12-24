import { cn } from '@/lib/utils';

/**
 * Original IncidentFlow pulse mark: a rounded violet tile with a signal trace
 * and a cyan relay point. The trace can animate once when its link is hovered.
 */
export default function PulseMark({ className }) {
  return (
    <svg
      viewBox="0 0 36 36"
      className={cn('size-8 shrink-0', className)}
      aria-hidden="true"
      focusable="false"
    >
      <rect
        className="pulse-mark-tile"
        x="2"
        y="2"
        width="32"
        height="32"
        rx="9"
        fill="var(--primary)"
      />
      <path
        className="pulse-trace"
        d="M7 20h5l3-8 4 14 3-8h7"
        fill="none"
        stroke="var(--primary-foreground)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="pulse-node" cx="28" cy="10" r="2.2" fill="var(--cyan)" />
    </svg>
  );
}
