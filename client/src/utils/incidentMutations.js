export const EDITABLE_INCIDENT_FIELDS = Object.freeze([
  'title',
  'description',
  'category',
  'affectedService',
]);

export const INCIDENT_CATEGORY_VALUES = Object.freeze([
  'infrastructure',
  'application',
  'database',
  'network',
  'security',
  'other',
]);

export const LIMITS = Object.freeze({
  TITLE_MIN: 5,
  TITLE_MAX: 150,
  DESCRIPTION_MIN: 10,
  DESCRIPTION_MAX: 5000,
  AFFECTED_SERVICE_MAX: 100,
  RESOLUTION_NOTES_MAX: 3000,
  COMMENT_MAX: 1000,
  REOPEN_REASON_MAX: 500,
});

function toText(value) {
  return typeof value === 'string' ? value : '';
}

export function getEditableDraft(incident) {
  return {
    title: toText(incident?.title),
    description: toText(incident?.description),
    category: toText(incident?.category),
    affectedService: toText(incident?.affectedService),
  };
}

/**
 * Fields the user changed compared with the snapshot captured on open.
 */
export function getChangedEditableFields(base, draft) {
  const changed = [];
  for (const field of EDITABLE_INCIDENT_FIELDS) {
    if (toText(base?.[field]).trim() !== toText(draft?.[field]).trim()) {
      changed.push(field);
    }
  }
  return changed;
}

/**
 * Payload with only the changed fields and the captured version.
 */
export function buildIncidentUpdatePayload({ draft, changedFields, version }) {
  const payload = {};
  for (const field of changedFields) {
    if (EDITABLE_INCIDENT_FIELDS.includes(field)) {
      payload[field] = toText(draft?.[field]).trim();
    }
  }
  payload.version = version;
  return payload;
}

/**
 * After a stale-version conflict and loading the latest incident, resend only
 * the fields the user changed that still differ from the latest values. Use
 * the latest server version.
 */
export function buildConflictResubmitPayload({ draft, changedFields, latest }) {
  const latestDraft = getEditableDraft(latest);
  const payload = {};
  const fields = [];

  for (const field of changedFields) {
    if (!EDITABLE_INCIDENT_FIELDS.includes(field)) {
      continue;
    }
    const draftValue = toText(draft?.[field]).trim();
    if (draftValue !== toText(latestDraft[field]).trim()) {
      payload[field] = draftValue;
      fields.push(field);
    }
  }

  payload.version = latest?.version;
  return { payload, fields };
}

export function validateEditableDraft(draft) {
  const errors = {};
  const title = toText(draft?.title).trim();
  const description = toText(draft?.description).trim();
  const affectedService = toText(draft?.affectedService).trim();
  const category = toText(draft?.category);

  if (!title) {
    errors.title = 'Title is required';
  } else if (title.length < LIMITS.TITLE_MIN) {
    errors.title = `Title must be at least ${LIMITS.TITLE_MIN} characters`;
  } else if (title.length > LIMITS.TITLE_MAX) {
    errors.title = `Title must be at most ${LIMITS.TITLE_MAX} characters`;
  }

  if (!description) {
    errors.description = 'Description is required';
  } else if (description.length < LIMITS.DESCRIPTION_MIN) {
    errors.description = `Description must be at least ${LIMITS.DESCRIPTION_MIN} characters`;
  } else if (description.length > LIMITS.DESCRIPTION_MAX) {
    errors.description = `Description must be at most ${LIMITS.DESCRIPTION_MAX} characters`;
  }

  if (!category || !INCIDENT_CATEGORY_VALUES.includes(category)) {
    errors.category = 'Select a valid category';
  }

  if (!affectedService) {
    errors.affectedService = 'Affected service is required';
  } else if (affectedService.length > LIMITS.AFFECTED_SERVICE_MAX) {
    errors.affectedService = `Affected service must be at most ${LIMITS.AFFECTED_SERVICE_MAX} characters`;
  }

  return errors;
}

export function validateResolutionNotes(value) {
  const notes = toText(value).trim();
  if (!notes) {
    return 'Resolution notes are required';
  }
  if (notes.length > LIMITS.RESOLUTION_NOTES_MAX) {
    return `Resolution notes must be at most ${LIMITS.RESOLUTION_NOTES_MAX} characters`;
  }
  return '';
}

export function validateReopenReason(value) {
  const reason = toText(value).trim();
  if (!reason) {
    return 'A reason for reopening is required';
  }
  if (reason.length > LIMITS.REOPEN_REASON_MAX) {
    return `Reason must be at most ${LIMITS.REOPEN_REASON_MAX} characters`;
  }
  return '';
}

export function validateComment(value) {
  const message = toText(value).trim();
  if (!message) {
    return 'Write a comment before sending';
  }
  if (message.length > LIMITS.COMMENT_MAX) {
    return `Comment must be at most ${LIMITS.COMMENT_MAX} characters`;
  }
  return '';
}

export default {
  EDITABLE_INCIDENT_FIELDS,
  LIMITS,
  getEditableDraft,
  getChangedEditableFields,
  buildIncidentUpdatePayload,
  buildConflictResubmitPayload,
  validateEditableDraft,
  validateResolutionNotes,
  validateReopenReason,
  validateComment,
};
