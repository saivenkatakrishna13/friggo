export const INCIDENT_PRIORITIES = Object.freeze({
  P1: 'P1',
  P2: 'P2',
  P3: 'P3',
  P4: 'P4',
});

export const INCIDENT_PRIORITY_VALUES = Object.freeze(Object.values(INCIDENT_PRIORITIES));

export const DEFAULT_INCIDENT_PRIORITY = INCIDENT_PRIORITIES.P3;

export const INCIDENT_STATUSES = Object.freeze({
  REPORTED: 'reported',
  INVESTIGATING: 'investigating',
  MONITORING: 'monitoring',
  RESOLVED: 'resolved',
});

export const INCIDENT_STATUS_VALUES = Object.freeze(Object.values(INCIDENT_STATUSES));

export const DEFAULT_INCIDENT_STATUS = INCIDENT_STATUSES.REPORTED;

export const INCIDENT_CATEGORIES = Object.freeze({
  INFRASTRUCTURE: 'infrastructure',
  APPLICATION: 'application',
  DATABASE: 'database',
  NETWORK: 'network',
  SECURITY: 'security',
  OTHER: 'other',
});

export const INCIDENT_CATEGORY_VALUES = Object.freeze(Object.values(INCIDENT_CATEGORIES));

export const INCIDENT_ACTIVITY_ACTIONS = Object.freeze({
  INCIDENT_CREATED: 'incident_created',
  INCIDENT_UPDATED: 'incident_updated',
  STATUS_CHANGED: 'status_changed',
  PRIORITY_CHANGED: 'priority_changed',
  ASSIGNED: 'assigned',
  REASSIGNED: 'reassigned',
  UNASSIGNED: 'unassigned',
  COMMENT_ADDED: 'comment_added',
  RESOLVED: 'resolved',
  REOPENED: 'reopened',
});

export const INCIDENT_ACTIVITY_ACTION_VALUES = Object.freeze(
  Object.values(INCIDENT_ACTIVITY_ACTIONS)
);

export const INCIDENT_CHANGE_FIELDS = Object.freeze({
  TITLE: 'title',
  DESCRIPTION: 'description',
  PRIORITY: 'priority',
  STATUS: 'status',
  CATEGORY: 'category',
  AFFECTED_SERVICE: 'affectedService',
  ASSIGNED_TO: 'assignedTo',
  RESOLUTION_NOTES: 'resolutionNotes',
  RESOLVED_AT: 'resolvedAt',
  RESOLVED_BY: 'resolvedBy',
});

export const INCIDENT_CHANGE_FIELD_VALUES = Object.freeze(Object.values(INCIDENT_CHANGE_FIELDS));

export const INCIDENT_VALIDATION_LIMITS = Object.freeze({
  TITLE_MIN_LENGTH: 5,
  TITLE_MAX_LENGTH: 150,
  DESCRIPTION_MIN_LENGTH: 10,
  DESCRIPTION_MAX_LENGTH: 5000,
  AFFECTED_SERVICE_MAX_LENGTH: 100,
  RESOLUTION_NOTES_MAX_LENGTH: 3000,
  ACTIVITY_MESSAGE_MAX_LENGTH: 1000,
  ACTIVITY_CHANGE_VALUE_MAX_LENGTH: 5000,
  ACTIVITY_CHANGES_MAX_LENGTH: 50,
});

export const INCIDENT_NUMBER_PATTERN = /^INC-\d{4,}$/;

export const INCIDENT_STATUS_LABELS = Object.freeze({
  [INCIDENT_STATUSES.REPORTED]: 'Reported',
  [INCIDENT_STATUSES.INVESTIGATING]: 'Investigating',
  [INCIDENT_STATUSES.MONITORING]: 'Monitoring',
  [INCIDENT_STATUSES.RESOLVED]: 'Resolved',
});

// Status transitions allowed through the status endpoint. Resolution and
// reopening have dedicated endpoints with their own rules.
export const INCIDENT_STATUS_TRANSITIONS = Object.freeze({
  [INCIDENT_STATUSES.REPORTED]: Object.freeze([INCIDENT_STATUSES.INVESTIGATING]),
  [INCIDENT_STATUSES.INVESTIGATING]: Object.freeze([INCIDENT_STATUSES.MONITORING]),
  [INCIDENT_STATUSES.MONITORING]: Object.freeze([INCIDENT_STATUSES.INVESTIGATING]),
  [INCIDENT_STATUSES.RESOLVED]: Object.freeze([]),
});

export const INCIDENT_PAGINATION = Object.freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_LIST_LIMIT: 10,
  DEFAULT_ACTIVITY_LIMIT: 20,
  MAX_LIMIT: 100,
});

export const INCIDENT_REOPEN_REASON_MAX_LENGTH = 500;
