import { useHealthStatus } from '@/hooks/useHealthStatus';
import { apiStatus } from '@/utils/apiStatus';

export default function ApiIndicator({ compact = false, mirror = false }) {
  const health = useHealthStatus({ monitor: !mirror });
  const { label, tone } = apiStatus(health);
  const checked = Math.max(health.dataUpdatedAt, health.errorUpdatedAt);
  const title = checked
    ? `${label} · Last checked ${new Date(checked).toLocaleTimeString()}`
    : label;

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-medium leading-4"
      style={{ color: `var(--${tone})` }}
      title={title}
      role="status"
    >
      <span
        aria-hidden="true"
        className="status-dot [--dot-color:currentColor]"
        data-live={tone !== 'danger'}
      />
      <span className={compact ? 'sr-only' : undefined}>{label}</span>
    </span>
  );
}
