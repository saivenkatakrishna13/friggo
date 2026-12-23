export const INCIDENT_SUMMARY_PROJECTION =
  'incidentNumber title priority status category affectedService reportedBy assignedTo createdAt updatedAt';

export const INCIDENT_SUMMARY_POPULATE = Object.freeze([
  { path: 'reportedBy', select: 'name' },
  { path: 'assignedTo', select: 'name' },
]);

function toIsoString(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function getVersion(incident) {
  const version = incident.__v;
  return Number.isInteger(version) && version >= 0 ? version : 0;
}

function getUserIdentifier(user) {
  const identifier = user._id ?? user.id;
  return identifier === undefined || identifier === null ? null : String(identifier);
}

/**
 * Build the safe user summary used for relationships and activity actors.
 * Returns null when a historical user reference no longer exists and uses a
 * readable fallback when the stored name is missing.
 */
export function toUserSummary(user) {
  if (!user || typeof user !== 'object') {
    return null;
  }

  const id = getUserIdentifier(user);
  if (!id) {
    return null;
  }

  return {
    id,
    name: typeof user.name === 'string' && user.name.trim().length > 0 ? user.name : 'Unknown user',
  };
}

/**
 * Full incident response. Excludes Mongoose internals except the mapped version.
 */
export function toIncidentDetail(incident) {
  return {
    id: String(incident._id ?? incident.id),
    incidentNumber: incident.incidentNumber,
    title: incident.title,
    description: incident.description,
    priority: incident.priority,
    status: incident.status,
    category: incident.category,
    affectedService: incident.affectedService,
    reportedBy: toUserSummary(incident.reportedBy),
    assignedTo: toUserSummary(incident.assignedTo),
    resolutionNotes: typeof incident.resolutionNotes === 'string' ? incident.resolutionNotes : '',
    resolvedAt: toIsoString(incident.resolvedAt),
    resolvedBy: toUserSummary(incident.resolvedBy),
    version: getVersion(incident),
    createdAt: toIsoString(incident.createdAt),
    updatedAt: toIsoString(incident.updatedAt),
  };
}

/**
 * Compact incident list projection. Excludes descriptions, resolution data and
 * activity history.
 */
export function toIncidentSummary(incident) {
  return {
    id: String(incident._id ?? incident.id),
    incidentNumber: incident.incidentNumber,
    title: incident.title,
    priority: incident.priority,
    status: incident.status,
    category: incident.category,
    affectedService: incident.affectedService,
    reportedBy: toUserSummary(incident.reportedBy),
    assignedTo: toUserSummary(incident.assignedTo),
    createdAt: toIsoString(incident.createdAt),
    updatedAt: toIsoString(incident.updatedAt),
  };
}

/**
 * Activity timeline response with structured change entries.
 */
export function toActivityResponse(activity) {
  const changes = Array.isArray(activity.changes)
    ? activity.changes.map((change) => ({
        field: change.field,
        previousValue: change.previousValue ?? null,
        newValue: change.newValue ?? null,
      }))
    : [];

  return {
    id: String(activity._id ?? activity.id),
    action: activity.action,
    message: activity.message,
    actor: toUserSummary(activity.actor),
    changes,
    createdAt: toIsoString(activity.createdAt),
  };
}

export default {
  toUserSummary,
  toIncidentDetail,
  toIncidentSummary,
  toActivityResponse,
};
