import {
  DEFAULT_LIST_STATE,
  INCIDENT_CATEGORIES,
  INCIDENT_PRIORITIES,
  INCIDENT_STATUSES,
  LIST_FILTER_KEYS,
  LIST_PAGE_LIMITS,
  LIST_SORT_FIELDS,
  LIST_SORT_ORDERS,
} from '@/utils/constants';
import { isValidObjectId, isValidUtcCalendarDate, validateDateRange } from '@/utils/validation';

function parsePositiveInteger(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
    return fallback;
  }

  return parsed;
}

/**
 * Read the URL search params into effective list controls. Unknown or
 * malformed values fall back safely and are never sent to the API.
 */
export function readIncidentListState(searchParams) {
  const rawPage = searchParams.get('page');
  const maxPage = Math.floor(Number.MAX_SAFE_INTEGER / 100);
  const page = parsePositiveInteger(rawPage, 1, maxPage);
  const rawLimit = parsePositiveInteger(searchParams.get('limit'), 10, 100);
  const limit = LIST_PAGE_LIMITS.includes(rawLimit) ? rawLimit : DEFAULT_LIST_STATE.limit;

  const rawSearch = (searchParams.get('search') ?? '').trim();
  const rawStatus = searchParams.get('status') ?? '';
  const rawPriority = searchParams.get('priority') ?? '';
  const rawCategory = searchParams.get('category') ?? '';
  const rawAssignedTo = searchParams.get('assignedTo') ?? '';
  const rawReportedBy = searchParams.get('reportedBy') ?? '';
  const rawFrom = searchParams.get('from') ?? '';
  const rawTo = searchParams.get('to') ?? '';
  const rawSortBy = searchParams.get('sortBy') ?? '';
  const rawOrder = searchParams.get('order') ?? '';

  const status = INCIDENT_STATUSES.includes(rawStatus) ? rawStatus : '';
  const priority = INCIDENT_PRIORITIES.includes(rawPriority) ? rawPriority : '';
  const category = INCIDENT_CATEGORIES.includes(rawCategory) ? rawCategory : '';
  const assignedTo =
    rawAssignedTo === 'me' || rawAssignedTo === 'unassigned' || isValidObjectId(rawAssignedTo)
      ? rawAssignedTo
      : '';
  const reportedBy = rawReportedBy === 'me' || isValidObjectId(rawReportedBy) ? rawReportedBy : '';
  const from = isValidUtcCalendarDate(rawFrom) ? rawFrom : '';
  const to = isValidUtcCalendarDate(rawTo) ? rawTo : '';
  const sortBy = LIST_SORT_FIELDS.includes(rawSortBy) ? rawSortBy : DEFAULT_LIST_STATE.sortBy;
  const order = LIST_SORT_ORDERS.includes(rawOrder) ? rawOrder : DEFAULT_LIST_STATE.order;

  const dateErrors = validateDateRange(rawFrom, rawTo);
  if (rawFrom && !isValidUtcCalendarDate(rawFrom)) {
    dateErrors.from = 'Use a real date in YYYY-MM-DD format';
  }
  if (rawTo && !isValidUtcCalendarDate(rawTo)) {
    dateErrors.to = 'Use a real date in YYYY-MM-DD format';
  }

  const hasActiveFilters = Boolean(
    rawSearch ||
    rawStatus ||
    rawPriority ||
    rawCategory ||
    rawAssignedTo ||
    rawReportedBy ||
    rawFrom ||
    rawTo
  );

  return {
    page,
    limit,
    search: rawSearch,
    status,
    priority,
    category,
    assignedTo,
    reportedBy,
    from,
    to,
    sortBy,
    order,
    dateErrors,
    hasDateErrors: Object.keys(dateErrors).length > 0,
    hasActiveFilters,
  };
}

export function clearListFilters(searchParams) {
  const next = new URLSearchParams(searchParams);
  for (const key of LIST_FILTER_KEYS) {
    next.delete(key);
  }
  next.delete('page');
  return next;
}
