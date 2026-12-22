const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 60 * SECONDS_PER_MINUTE;
const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR;
const EMPTY_VALUE = '—';

/**
 * Format an uptime in seconds as a short readable value, for example "2d 4h 15m 3s".
 */
export function formatUptime(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return EMPTY_VALUE;
  }

  const seconds = Math.floor(totalSeconds);
  const days = Math.floor(seconds / SECONDS_PER_DAY);
  const hours = Math.floor((seconds % SECONDS_PER_DAY) / SECONDS_PER_HOUR);
  const minutes = Math.floor((seconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const remainingSeconds = seconds % SECONDS_PER_MINUTE;

  const parts = [];

  if (days > 0) {
    parts.push(`${days}d`);
  }

  if (days > 0 || hours > 0) {
    parts.push(`${hours}h`);
  }

  if (days > 0 || hours > 0 || minutes > 0) {
    parts.push(`${minutes}m`);
  }

  parts.push(`${remainingSeconds}s`);

  return parts.join(' ');
}

/**
 * Format a timestamp value as a local date and time.
 */
export function formatTimestamp(timestamp) {
  if (!timestamp) {
    return EMPTY_VALUE;
  }

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return EMPTY_VALUE;
  }

  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  });
}
