import { CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from '@/utils/constants';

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

/**
 * Format an API timestamp explicitly in UTC so incident dates and server-side
 * UTC date filters always agree.
 */
export function formatUtcDateTime(timestamp) {
  if (!timestamp) {
    return EMPTY_VALUE;
  }

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return EMPTY_VALUE;
  }

  const formatted = date.toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  });

  return `${formatted} UTC`;
}

export function parseUtcDateKey(dateKey) {
  if (typeof dateKey !== 'string') {
    return null;
  }

  const date = new Date(`${dateKey}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatUtcShortDate(dateKey) {
  const date = parseUtcDateKey(dateKey);
  if (!date) {
    return dateKey || EMPTY_VALUE;
  }

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatUtcLongDate(dateKey) {
  const date = parseUtcDateKey(dateKey);
  if (!date) {
    return dateKey || EMPTY_VALUE;
  }

  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatCount(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return '0';
  }

  return new Intl.NumberFormat('en-US').format(numeric);
}

export function getInitials(name) {
  if (typeof name !== 'string' || name.trim().length === 0) {
    return '?';
  }

  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('');
}

const RELATIVE_UNITS = [
  ['year', 365 * SECONDS_PER_DAY],
  ['month', 30 * SECONDS_PER_DAY],
  ['week', 7 * SECONDS_PER_DAY],
  ['day', SECONDS_PER_DAY],
  ['hour', SECONDS_PER_HOUR],
  ['minute', SECONDS_PER_MINUTE],
];

/**
 * Short relative time such as "5 min ago". Falls back to the exact UTC date
 * for values older than about a year or invalid timestamps.
 */
export function formatRelativeTime(timestamp, now = Date.now()) {
  if (!timestamp) {
    return EMPTY_VALUE;
  }

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return EMPTY_VALUE;
  }

  const diffSeconds = Math.round((now - date.getTime()) / 1000);
  if (Math.abs(diffSeconds) < 45) {
    return 'Just now';
  }

  const formatter =
    typeof Intl !== 'undefined' && Intl.RelativeTimeFormat
      ? new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'short' })
      : null;
  const absolute = Math.abs(diffSeconds);

  for (const [unit, seconds] of RELATIVE_UNITS) {
    if (absolute >= seconds) {
      const value = Math.round(diffSeconds / seconds);
      if (unit === 'month' && Math.abs(value) >= 12) {
        return formatUtcDateTime(timestamp);
      }
      return formatter ? formatter.format(-value, unit) : `${value} ${unit} ago`;
    }
  }

  return 'Just now';
}

export function getStatusLabel(status) {
  return STATUS_LABELS[status] ?? status ?? EMPTY_VALUE;
}

export function getPriorityLabel(priority) {
  return PRIORITY_LABELS[priority]
    ? `${priority} · ${PRIORITY_LABELS[priority]}`
    : priority || EMPTY_VALUE;
}

export function getCategoryLabel(category) {
  return CATEGORY_LABELS[category] ?? category ?? EMPTY_VALUE;
}
