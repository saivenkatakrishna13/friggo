import Incident from '../models/Incident.js';
import IncidentActivity from '../models/IncidentActivity.js';
import ApiError from '../utils/ApiError.js';
import { buildPagination, getPaginationSkip } from '../utils/pagination.js';

const INCIDENT_NOT_FOUND_MESSAGE = 'Incident not found';
const ACTIVITY_PROJECTION = 'action message changes actor createdAt';

/**
 * Append one activity record. Pass a transaction session when the activity
 * belongs with an incident change so both writes commit or roll back together.
 */
export async function createActivity(
  { incidentId, actorId, action, message, changes = [] },
  session
) {
  const payload = {
    incident: incidentId,
    actor: actorId,
    action,
    message,
    changes,
  };

  const [activity] = await IncidentActivity.create([payload], session ? { session } : undefined);
  return activity;
}

/**
 * Return a paginated, newest-first activity timeline for one incident.
 * Returns 404 when the incident does not exist.
 */
export async function listIncidentActivities(incidentId, { page, limit }) {
  const incidentExists = await Incident.exists({ _id: incidentId });

  if (!incidentExists) {
    throw new ApiError(404, INCIDENT_NOT_FOUND_MESSAGE);
  }

  const skip = getPaginationSkip(page, limit);
  const filter = { incident: incidentId };

  const [totalItems, activities] = await Promise.all([
    IncidentActivity.countDocuments(filter),
    IncidentActivity.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .populate({ path: 'actor', select: 'name' })
      .select(ACTIVITY_PROJECTION)
      .lean(),
  ]);

  return {
    activities,
    pagination: buildPagination({ page, limit, totalItems }),
  };
}

export default {
  createActivity,
  listIncidentActivities,
};
