import { Types } from 'mongoose';
import Incident from '../models/Incident.js';
import {
  DEFAULT_INCIDENT_PRIORITY,
  DEFAULT_INCIDENT_STATUS,
  INCIDENT_ACTIVITY_ACTIONS,
  INCIDENT_CHANGE_FIELDS,
  INCIDENT_STATUSES,
} from '../constants/incident.constants.js';
import ApiError from '../utils/ApiError.js';
import { generateIncidentNumber } from '../utils/incidentNumber.js';
import { buildPagination, getPaginationSkip } from '../utils/pagination.js';
import { runInTransaction } from '../utils/transaction.js';
import {
  assertPermission,
  canChangeStatus,
  canEditIncident,
  canManageAssignment,
  canProvideReopenAssignee,
  canReopenIncident,
  canResolveIncident,
  canUpdatePriority,
  getStatusLabel,
  isAllowedStatusTransition,
  toIdString,
} from '../utils/incidentPermissions.js';
import { assertEligibleAssignee, findActiveEngineer, getUserDisplayName } from './user.service.js';
import { createActivity } from './incidentActivity.service.js';
import {
  INCIDENT_SUMMARY_POPULATE as LIST_POPULATE,
  INCIDENT_SUMMARY_PROJECTION as LIST_PROJECTION,
} from '../utils/incidentResponse.js';

const INCIDENT_NOT_FOUND_MESSAGE = 'Incident not found';
const CONFLICT_MESSAGE = 'This incident has been updated by another user. Refresh and try again.';
const RESOLVED_INCIDENT_MESSAGE = 'Resolved incidents cannot be modified until they are reopened';
const RESOLVE_ENDPOINT_MESSAGE = 'Incidents must be resolved through the resolve endpoint';
const REOPEN_REQUIRED_MESSAGE =
  'Resolved incidents must be reopened before their status can change';

const DETAIL_POPULATE = [
  { path: 'reportedBy', select: 'name' },
  { path: 'assignedTo', select: 'name' },
  { path: 'resolvedBy', select: 'name' },
];

const EDITABLE_FIELDS = Object.freeze(['title', 'description', 'category', 'affectedService']);
const DAY_IN_MS = 24 * 60 * 60 * 1000;
const SEARCH_FIELDS = Object.freeze(['incidentNumber', 'title', 'description', 'affectedService']);
const LIST_SORT_FIELDS = Object.freeze(['createdAt', 'updatedAt', 'priority']);
const ACTOR_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

function getStoredVersion(incident) {
  return Number.isInteger(incident.__v) && incident.__v >= 0 ? incident.__v : 0;
}

function assertVersion(incident, expectedVersion) {
  if (getStoredVersion(incident) !== expectedVersion) {
    throw new ApiError(409, CONFLICT_MESSAGE);
  }
}

async function saveIncident(incident, session) {
  try {
    await incident.save({ session });
  } catch (error) {
    if (error?.name === 'VersionError') {
      throw new ApiError(409, CONFLICT_MESSAGE);
    }

    throw error;
  }
}

async function loadIncidentForMutation(incidentId, session) {
  const incident = await Incident.findById(incidentId).session(session);

  if (!incident) {
    throw new ApiError(404, INCIDENT_NOT_FOUND_MESSAGE);
  }

  return incident;
}

async function loadIncidentDetail(incidentId, session) {
  // Multiple populate paths must share the transaction session sequentially.
  const paths = session
    ? DETAIL_POPULATE.map((path) => ({ ...path, ordered: true }))
    : DETAIL_POPULATE;
  let query = Incident.findById(incidentId).populate(paths);
  if (session) {
    query = query.session(session);
  }

  const incident = await query.lean();

  if (!incident) {
    throw new ApiError(404, INCIDENT_NOT_FOUND_MESSAGE);
  }

  return incident;
}

/**
 * Fetch one incident with safe reporter, assignee and resolver summaries.
 */
export async function getIncidentById(incidentId) {
  return loadIncidentDetail(incidentId);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getActorObjectId(actor) {
  const actorId = String(actor?.id ?? actor?._id ?? '');

  if (!ACTOR_ID_PATTERN.test(actorId)) {
    throw new ApiError(401, 'Authentication required');
  }

  return new Types.ObjectId(actorId);
}

function parseUtcDateStartMs(dateString) {
  return new Date(`${dateString}T00:00:00.000Z`).getTime();
}

function buildIncidentFilter({ filters = {}, actor } = {}) {
  const query = {};

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.priority) {
    query.priority = filters.priority;
  }

  if (filters.category) {
    query.category = filters.category;
  }

  if (filters.assignedTo) {
    if (filters.assignedTo === 'unassigned') {
      query.assignedTo = null;
    } else if (filters.assignedTo === 'me') {
      query.assignedTo = getActorObjectId(actor);
    } else {
      query.assignedTo = new Types.ObjectId(filters.assignedTo);
    }
  }

  if (filters.reportedBy) {
    query.reportedBy =
      filters.reportedBy === 'me'
        ? getActorObjectId(actor)
        : new Types.ObjectId(filters.reportedBy);
  }

  if (filters.search) {
    const escapedSearch = escapeRegex(filters.search);
    query.$or = SEARCH_FIELDS.map((field) => ({
      [field]: { $regex: escapedSearch, $options: 'i' },
    }));
  }

  if (filters.from || filters.to) {
    const createdAt = {};

    if (filters.from) {
      createdAt.$gte = new Date(parseUtcDateStartMs(filters.from));
    }

    if (filters.to) {
      createdAt.$lt = new Date(parseUtcDateStartMs(filters.to) + DAY_IN_MS);
    }

    query.createdAt = createdAt;
  }

  return query;
}

function buildIncidentSort(filters = {}) {
  const sortBy = LIST_SORT_FIELDS.includes(filters.sortBy) ? filters.sortBy : 'createdAt';
  const order = filters.order === 'asc' ? 'asc' : 'desc';
  const direction = order === 'asc' ? 1 : -1;

  return { [sortBy]: direction, _id: direction };
}

// Use the last displayed sort value and ID so inserts before that row cannot shift the next page.
async function cursorPage(query, sort, limit, cursor) {
  const [field, direction] = Object.entries(sort)[0];
  const comparison = direction === 1 ? '$gt' : '$lt';
  let filter = query;
  if (cursor !== 'start') {
    const [, , raw, id] = cursor.split('.');
    const value = field === 'priority' ? raw : new Date(Number(raw));
    filter = {
      $and: [
        query,
        {
          $or: [
            { [field]: { [comparison]: value } },
            { [field]: value, _id: { [comparison]: new Types.ObjectId(id) } },
          ],
        },
      ],
    };
  }
  const incidents = await Incident.find(filter)
    .sort(sort)
    .limit(limit + 1)
    .select(LIST_PROJECTION)
    .populate(LIST_POPULATE)
    .lean();
  const hasNextPage = incidents.length > limit;
  let nextCursor = null;
  if (hasNextPage) {
    incidents.pop();
    const last = incidents.at(-1);
    const value = field === 'priority' ? last.priority : last[field].getTime();
    nextCursor = [field, direction === 1 ? 'asc' : 'desc', value, last._id].join('.');
  }
  return { incidents, pagination: { limit, hasNextPage, nextCursor } };
}

/**
 * Paginated incident list with optional filters and deterministic sorting.
 * Counts all records that match the filter before applying pagination.
 */
export async function listIncidents({ page = 1, limit = 10, filters = {}, actor } = {}) {
  const query = buildIncidentFilter({ filters, actor });
  const sort = buildIncidentSort(filters);
  if (filters.cursor) return cursorPage(query, sort, limit, filters.cursor);
  const skip = getPaginationSkip(page, limit);

  const [totalItems, incidents] = await Promise.all([
    Incident.countDocuments(query),
    Incident.find(query)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .select(LIST_PROJECTION)
      .populate(LIST_POPULATE)
      .lean(),
  ]);

  return {
    incidents,
    pagination: buildPagination({ page, limit, totalItems }),
  };
}

/**
 * Create an incident, generate its number and write its creation and optional
 * initial assignment activities in one transaction.
 */
export async function createIncident({ actor, data }) {
  return runInTransaction(async (session) => {
    let assignee = null;

    if (data.assignedTo) {
      assignee = await assertEligibleAssignee(data.assignedTo, session);
    }

    const incidentNumber = await generateIncidentNumber(session);

    const [incident] = await Incident.create(
      [
        {
          incidentNumber,
          title: data.title,
          description: data.description,
          priority: data.priority ?? DEFAULT_INCIDENT_PRIORITY,
          status: DEFAULT_INCIDENT_STATUS,
          category: data.category,
          affectedService: data.affectedService,
          reportedBy: actor.id,
          assignedTo: assignee ? assignee.id : null,
        },
      ],
      { session }
    );

    await createActivity(
      {
        incidentId: incident._id,
        actorId: actor.id,
        action: INCIDENT_ACTIVITY_ACTIONS.INCIDENT_CREATED,
        message: `Incident ${incident.incidentNumber} created.`,
      },
      session
    );

    if (assignee) {
      await createActivity(
        {
          incidentId: incident._id,
          actorId: actor.id,
          action: INCIDENT_ACTIVITY_ACTIONS.ASSIGNED,
          message: `Incident assigned to ${assignee.name}.`,
          changes: [
            {
              field: INCIDENT_CHANGE_FIELDS.ASSIGNED_TO,
              previousValue: null,
              newValue: assignee.id,
            },
          ],
        },
        session
      );
    }

    return loadIncidentDetail(incident._id, session);
  });
}

/**
 * Update editable incident fields. Records one activity with only the fields
 * that actually changed and skips writing when values are identical.
 */
export async function updateIncident({ incidentId, actor, data }) {
  return runInTransaction(async (session) => {
    const incident = await loadIncidentForMutation(incidentId, session);

    assertPermission(canEditIncident(actor, incident));
    assertVersion(incident, data.version);

    if (incident.status === INCIDENT_STATUSES.RESOLVED) {
      throw new ApiError(409, RESOLVED_INCIDENT_MESSAGE);
    }

    const changes = [];

    for (const field of EDITABLE_FIELDS) {
      if (!Object.hasOwn(data, field)) {
        continue;
      }

      const previousValue = incident[field] ?? '';
      const newValue = data[field];

      if (previousValue === newValue) {
        continue;
      }

      incident[field] = newValue;
      changes.push({ field, previousValue, newValue });
    }

    if (changes.length === 0) {
      return loadIncidentDetail(incidentId, session);
    }

    await saveIncident(incident, session);
    await createActivity(
      {
        incidentId: incident._id,
        actorId: actor.id,
        action: INCIDENT_ACTIVITY_ACTIONS.INCIDENT_UPDATED,
        message: `Incident updated: ${changes.map((change) => change.field).join(', ')}.`,
        changes,
      },
      session
    );

    return loadIncidentDetail(incidentId, session);
  });
}

/**
 * Assign, reassign, claim or unassign an incident.
 */
export async function updateIncidentAssignee({ incidentId, actor, data }) {
  return runInTransaction(async (session) => {
    const incident = await loadIncidentForMutation(incidentId, session);
    const nextAssigneeId = data.assignedTo === null ? null : String(data.assignedTo);

    assertPermission(canManageAssignment(actor, incident, nextAssigneeId));
    assertVersion(incident, data.version);

    if (incident.status === INCIDENT_STATUSES.RESOLVED) {
      throw new ApiError(409, RESOLVED_INCIDENT_MESSAGE);
    }

    const currentAssigneeId = toIdString(incident.assignedTo);

    if (currentAssigneeId === nextAssigneeId) {
      throw new ApiError(
        409,
        nextAssigneeId === null
          ? 'Incident is not assigned to any engineer'
          : 'Incident is already assigned to that engineer'
      );
    }

    let nextAssignee = null;
    if (nextAssigneeId) {
      nextAssignee = await assertEligibleAssignee(nextAssigneeId, session);
    }

    let previousName = null;
    if (currentAssigneeId) {
      previousName = await getUserDisplayName(currentAssigneeId, session);
    }

    incident.assignedTo = nextAssigneeId;
    await saveIncident(incident, session);

    if (nextAssigneeId === null) {
      await createActivity(
        {
          incidentId: incident._id,
          actorId: actor.id,
          action: INCIDENT_ACTIVITY_ACTIONS.UNASSIGNED,
          message: `Incident unassigned from ${previousName}.`,
          changes: [
            {
              field: INCIDENT_CHANGE_FIELDS.ASSIGNED_TO,
              previousValue: currentAssigneeId,
              newValue: null,
            },
          ],
        },
        session
      );
    } else if (currentAssigneeId === null) {
      await createActivity(
        {
          incidentId: incident._id,
          actorId: actor.id,
          action: INCIDENT_ACTIVITY_ACTIONS.ASSIGNED,
          message: `Incident assigned to ${nextAssignee.name}.`,
          changes: [
            {
              field: INCIDENT_CHANGE_FIELDS.ASSIGNED_TO,
              previousValue: null,
              newValue: nextAssignee.id,
            },
          ],
        },
        session
      );
    } else {
      await createActivity(
        {
          incidentId: incident._id,
          actorId: actor.id,
          action: INCIDENT_ACTIVITY_ACTIONS.REASSIGNED,
          message: `Incident reassigned from ${previousName} to ${nextAssignee.name}.`,
          changes: [
            {
              field: INCIDENT_CHANGE_FIELDS.ASSIGNED_TO,
              previousValue: currentAssigneeId,
              newValue: nextAssignee.id,
            },
          ],
        },
        session
      );
    }

    return loadIncidentDetail(incidentId, session);
  });
}

/**
 * Change the incident priority. Records a priority_changed activity.
 */
export async function updateIncidentPriority({ incidentId, actor, data }) {
  return runInTransaction(async (session) => {
    const incident = await loadIncidentForMutation(incidentId, session);

    assertPermission(canUpdatePriority(actor, incident));
    assertVersion(incident, data.version);

    if (incident.status === INCIDENT_STATUSES.RESOLVED) {
      throw new ApiError(409, RESOLVED_INCIDENT_MESSAGE);
    }

    if (incident.priority === data.priority) {
      throw new ApiError(409, `Incident already has priority ${data.priority}`);
    }

    const previousPriority = incident.priority;
    incident.priority = data.priority;
    await saveIncident(incident, session);

    await createActivity(
      {
        incidentId: incident._id,
        actorId: actor.id,
        action: INCIDENT_ACTIVITY_ACTIONS.PRIORITY_CHANGED,
        message: `Priority changed from ${previousPriority} to ${data.priority}.`,
        changes: [
          {
            field: INCIDENT_CHANGE_FIELDS.PRIORITY,
            previousValue: previousPriority,
            newValue: data.priority,
          },
        ],
      },
      session
    );

    return loadIncidentDetail(incidentId, session);
  });
}

/**
 * Move an incident through the status workflow.
 */
export async function updateIncidentStatus({ incidentId, actor, data }) {
  return runInTransaction(async (session) => {
    const incident = await loadIncidentForMutation(incidentId, session);

    assertPermission(canChangeStatus(actor, incident));
    assertVersion(incident, data.version);

    const currentStatus = incident.status;
    const nextStatus = data.status;

    if (currentStatus === INCIDENT_STATUSES.RESOLVED) {
      throw new ApiError(409, REOPEN_REQUIRED_MESSAGE);
    }

    if (nextStatus === INCIDENT_STATUSES.RESOLVED) {
      throw new ApiError(409, RESOLVE_ENDPOINT_MESSAGE);
    }

    if (currentStatus === nextStatus) {
      throw new ApiError(409, `Incident is already in ${getStatusLabel(currentStatus)} status`);
    }

    if (!isAllowedStatusTransition(currentStatus, nextStatus)) {
      throw new ApiError(
        409,
        `Invalid status transition from ${getStatusLabel(currentStatus)} to ${getStatusLabel(nextStatus)}`
      );
    }

    if (
      currentStatus === INCIDENT_STATUSES.REPORTED &&
      nextStatus === INCIDENT_STATUSES.INVESTIGATING
    ) {
      const assigneeId = toIdString(incident.assignedTo);
      const activeAssignee = assigneeId ? await findActiveEngineer(assigneeId, session) : null;

      if (!activeAssignee) {
        throw new ApiError(
          409,
          'An incident must have an active assignee before investigation can start'
        );
      }
    }

    incident.status = nextStatus;
    await saveIncident(incident, session);

    await createActivity(
      {
        incidentId: incident._id,
        actorId: actor.id,
        action: INCIDENT_ACTIVITY_ACTIONS.STATUS_CHANGED,
        message: `Status changed from ${getStatusLabel(currentStatus)} to ${getStatusLabel(nextStatus)}.`,
        changes: [
          {
            field: INCIDENT_CHANGE_FIELDS.STATUS,
            previousValue: currentStatus,
            newValue: nextStatus,
          },
        ],
      },
      session
    );

    return loadIncidentDetail(incidentId, session);
  });
}

/**
 * Resolve a monitoring incident with server-generated resolution data.
 */
export async function resolveIncident({ incidentId, actor, data }) {
  return runInTransaction(async (session) => {
    const incident = await loadIncidentForMutation(incidentId, session);

    assertPermission(canResolveIncident(actor, incident));
    assertVersion(incident, data.version);

    if (incident.status === INCIDENT_STATUSES.RESOLVED) {
      throw new ApiError(409, 'Incident is already resolved');
    }

    if (incident.status !== INCIDENT_STATUSES.MONITORING) {
      throw new ApiError(409, 'Only incidents in Monitoring status can be resolved');
    }

    const resolvedAt = new Date();
    const previousResolutionNotes = incident.resolutionNotes || null;

    incident.status = INCIDENT_STATUSES.RESOLVED;
    incident.resolutionNotes = data.resolutionNotes;
    incident.resolvedAt = resolvedAt;
    incident.resolvedBy = actor.id;

    await saveIncident(incident, session);

    await createActivity(
      {
        incidentId: incident._id,
        actorId: actor.id,
        action: INCIDENT_ACTIVITY_ACTIONS.RESOLVED,
        message: `Incident resolved by ${actor.name}.`,
        changes: [
          {
            field: INCIDENT_CHANGE_FIELDS.STATUS,
            previousValue: INCIDENT_STATUSES.MONITORING,
            newValue: INCIDENT_STATUSES.RESOLVED,
          },
          {
            field: INCIDENT_CHANGE_FIELDS.RESOLUTION_NOTES,
            previousValue: previousResolutionNotes,
            newValue: data.resolutionNotes,
          },
          {
            field: INCIDENT_CHANGE_FIELDS.RESOLVED_AT,
            previousValue: null,
            newValue: resolvedAt.toISOString(),
          },
          {
            field: INCIDENT_CHANGE_FIELDS.RESOLVED_BY,
            previousValue: null,
            newValue: actor.id,
          },
        ],
      },
      session
    );

    return loadIncidentDetail(incidentId, session);
  });
}

/**
 * Reopen a resolved incident. The previous resolution data is preserved in
 * the reopened activity before the incident fields are cleared.
 */
export async function reopenIncident({ incidentId, actor, data }) {
  return runInTransaction(async (session) => {
    const incident = await loadIncidentForMutation(incidentId, session);

    assertPermission(canReopenIncident(actor, incident));
    assertVersion(incident, data.version);

    if (incident.status !== INCIDENT_STATUSES.RESOLVED) {
      throw new ApiError(409, 'Only resolved incidents can be reopened');
    }

    const previousResolutionNotes = incident.resolutionNotes ?? '';
    const previousResolvedAt =
      incident.resolvedAt instanceof Date
        ? incident.resolvedAt.toISOString()
        : incident.resolvedAt
          ? new Date(incident.resolvedAt).toISOString()
          : null;
    const previousResolvedBy = toIdString(incident.resolvedBy);
    const currentAssigneeId = toIdString(incident.assignedTo);
    const requestedAssigneeId =
      data.assignedTo === null || data.assignedTo === undefined ? null : String(data.assignedTo);

    const activeAssignee = currentAssigneeId
      ? await findActiveEngineer(currentAssigneeId, session)
      : null;

    let replacementAssignee = null;
    let replacementRejected = false;

    if (!activeAssignee) {
      if (!requestedAssigneeId) {
        throw new ApiError(
          409,
          'An active assignee is required to reopen this incident. Provide a replacement assignee.'
        );
      }

      if (!canProvideReopenAssignee(actor, incident)) {
        replacementRejected = true;
      } else {
        replacementAssignee = await assertEligibleAssignee(requestedAssigneeId, session);
      }
    } else if (requestedAssigneeId && requestedAssigneeId !== currentAssigneeId) {
      throw new ApiError(
        409,
        'A replacement assignee is only allowed when the current assignee is inactive'
      );
    }

    if (replacementRejected) {
      throw new ApiError(403, 'You do not have permission to change the incident assignee');
    }

    let previousAssigneeName = null;
    if (replacementAssignee && currentAssigneeId) {
      previousAssigneeName = await getUserDisplayName(currentAssigneeId, session);
    }

    incident.status = INCIDENT_STATUSES.INVESTIGATING;
    incident.resolutionNotes = '';
    incident.resolvedAt = null;
    incident.resolvedBy = null;

    if (replacementAssignee) {
      incident.assignedTo = replacementAssignee.id;
    }

    await saveIncident(incident, session);

    await createActivity(
      {
        incidentId: incident._id,
        actorId: actor.id,
        action: INCIDENT_ACTIVITY_ACTIONS.REOPENED,
        message: `Incident reopened by ${actor.name}. Reason: ${data.reason}`,
        changes: [
          {
            field: INCIDENT_CHANGE_FIELDS.STATUS,
            previousValue: INCIDENT_STATUSES.RESOLVED,
            newValue: INCIDENT_STATUSES.INVESTIGATING,
          },
          {
            field: INCIDENT_CHANGE_FIELDS.RESOLUTION_NOTES,
            previousValue: previousResolutionNotes || null,
            newValue: '',
          },
          {
            field: INCIDENT_CHANGE_FIELDS.RESOLVED_AT,
            previousValue: previousResolvedAt,
            newValue: null,
          },
          {
            field: INCIDENT_CHANGE_FIELDS.RESOLVED_BY,
            previousValue: previousResolvedBy,
            newValue: null,
          },
        ],
      },
      session
    );

    if (replacementAssignee) {
      const isReassignment = Boolean(currentAssigneeId);
      await createActivity(
        {
          incidentId: incident._id,
          actorId: actor.id,
          action: isReassignment
            ? INCIDENT_ACTIVITY_ACTIONS.REASSIGNED
            : INCIDENT_ACTIVITY_ACTIONS.ASSIGNED,
          message: isReassignment
            ? `Incident reassigned from ${previousAssigneeName} to ${replacementAssignee.name}.`
            : `Incident assigned to ${replacementAssignee.name}.`,
          changes: [
            {
              field: INCIDENT_CHANGE_FIELDS.ASSIGNED_TO,
              previousValue: currentAssigneeId,
              newValue: replacementAssignee.id,
            },
          ],
        },
        session
      );
    }

    return loadIncidentDetail(incidentId, session);
  });
}

/**
 * Add a plain-text comment to an incident. Allowed on resolved incidents.
 * Comments are stored only as comment_added activity records.
 */
export async function addIncidentComment({ incidentId, actor, data }) {
  const incidentExists = await Incident.exists({ _id: incidentId });

  if (!incidentExists) {
    throw new ApiError(404, INCIDENT_NOT_FOUND_MESSAGE);
  }

  const activity = await createActivity({
    incidentId,
    actorId: actor.id,
    action: INCIDENT_ACTIVITY_ACTIONS.COMMENT_ADDED,
    message: data.message,
  });

  const plain = typeof activity?.toObject === 'function' ? activity.toObject() : activity;

  return {
    ...plain,
    actor: { _id: actor.id, name: actor.name },
  };
}

export default {
  getIncidentById,
  listIncidents,
  createIncident,
  updateIncident,
  updateIncidentAssignee,
  updateIncidentPriority,
  updateIncidentStatus,
  resolveIncident,
  reopenIncident,
  addIncidentComment,
};
