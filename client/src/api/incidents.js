import apiClient from '@/api/axios';

const LIST_FILTER_KEYS = [
  'search',
  'status',
  'priority',
  'category',
  'assignedTo',
  'reportedBy',
  'from',
  'to',
  'sortBy',
  'order',
];

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

function toPositiveInteger(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    return fallback;
  }
  return parsed;
}

/**
 * Build an explicit, clean query object for GET /incidents.
 * Empty filter values are omitted.
 */
export function buildIncidentListParams(filters = {}) {
  const params = {
    page: toPositiveInteger(filters.page, DEFAULT_PAGE),
    limit: toPositiveInteger(filters.limit, DEFAULT_LIMIT, MAX_LIMIT),
  };

  for (const key of LIST_FILTER_KEYS) {
    const rawValue = filters[key];
    if (typeof rawValue !== 'string') {
      continue;
    }

    const trimmed = rawValue.trim();
    if (trimmed.length > 0) {
      params[key] = trimmed;
    }
  }

  return params;
}

/**
 * GET /incidents returns { incidents, pagination }.
 */
export async function fetchIncidents(filters = {}, { signal } = {}) {
  const params = buildIncidentListParams(filters);
  const response = await apiClient.get('/incidents', { params, signal });
  return response.data?.data;
}

/**
 * GET /incidents/:id returns the full safe incident detail.
 */
export async function fetchIncident(id, { signal } = {}) {
  const encodedId = encodeURIComponent(id);
  const response = await apiClient.get(`/incidents/${encodedId}`, { signal });
  return response.data?.data?.incident;
}

/**
 * GET /incidents/:id/activities returns a paginated, newest-first timeline.
 */
export async function fetchIncidentActivities(id, { page = 1, limit = 20 } = {}, { signal } = {}) {
  const encodedId = encodeURIComponent(id);
  const params = {
    page: toPositiveInteger(page, 1),
    limit: toPositiveInteger(limit, 20, MAX_LIMIT),
  };
  const response = await apiClient.get(`/incidents/${encodedId}/activities`, { params, signal });
  return response.data?.data;
}

/**
 * POST /incidents creates an incident with only the supported fields.
 */
export async function createIncidentRequest(payload) {
  const response = await apiClient.post('/incidents', payload);
  return response.data?.data?.incident;
}
