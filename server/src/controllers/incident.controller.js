import {
  addIncidentComment,
  createIncident as createIncidentService,
  getIncidentById,
  listIncidents as listIncidentsService,
  reopenIncident as reopenIncidentService,
  resolveIncident as resolveIncidentService,
  updateIncident as updateIncidentService,
  updateIncidentAssignee as updateIncidentAssigneeService,
  updateIncidentPriority as updateIncidentPriorityService,
  updateIncidentStatus as updateIncidentStatusService,
} from '../services/incident.service.js';
import { listIncidentActivities } from '../services/incidentActivity.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse } from '../utils/ApiResponse.js';
import {
  toActivityResponse,
  toIncidentDetail,
  toIncidentSummary,
} from '../utils/incidentResponse.js';

const CREATED_STATUS = 201;

/**
 * POST /api/v1/incidents
 */
export const createIncident = asyncHandler(async (req, res) => {
  const incident = await createIncidentService({
    actor: req.user,
    data: req.validated.body,
  });

  return successResponse(res, {
    statusCode: CREATED_STATUS,
    message: 'Incident created successfully',
    data: { incident: toIncidentDetail(incident) },
  });
});

/**
 * GET /api/v1/incidents
 */
export const listIncidents = asyncHandler(async (req, res) => {
  const { page, limit, ...filters } = req.validated.query;
  const { incidents, pagination } = await listIncidentsService({
    page,
    limit,
    filters,
    actor: req.user,
  });

  return successResponse(res, {
    message: 'Incidents retrieved successfully',
    data: {
      incidents: incidents.map(toIncidentSummary),
      pagination,
    },
  });
});

/**
 * GET /api/v1/incidents/:id
 */
export const getIncident = asyncHandler(async (req, res) => {
  const incident = await getIncidentById(req.validated.params.id);

  return successResponse(res, {
    message: 'Incident retrieved successfully',
    data: { incident: toIncidentDetail(incident) },
  });
});

/**
 * PATCH /api/v1/incidents/:id
 */
export const updateIncident = asyncHandler(async (req, res) => {
  const incident = await updateIncidentService({
    incidentId: req.validated.params.id,
    actor: req.user,
    data: req.validated.body,
  });

  return successResponse(res, {
    message: 'Incident updated successfully',
    data: { incident: toIncidentDetail(incident) },
  });
});

/**
 * PATCH /api/v1/incidents/:id/assignee
 */
export const updateIncidentAssignee = asyncHandler(async (req, res) => {
  const incident = await updateIncidentAssigneeService({
    incidentId: req.validated.params.id,
    actor: req.user,
    data: req.validated.body,
  });

  return successResponse(res, {
    message: 'Incident assignment updated successfully',
    data: { incident: toIncidentDetail(incident) },
  });
});

/**
 * PATCH /api/v1/incidents/:id/priority
 */
export const updateIncidentPriority = asyncHandler(async (req, res) => {
  const incident = await updateIncidentPriorityService({
    incidentId: req.validated.params.id,
    actor: req.user,
    data: req.validated.body,
  });

  return successResponse(res, {
    message: 'Incident priority updated successfully',
    data: { incident: toIncidentDetail(incident) },
  });
});

/**
 * PATCH /api/v1/incidents/:id/status
 */
export const updateIncidentStatus = asyncHandler(async (req, res) => {
  const incident = await updateIncidentStatusService({
    incidentId: req.validated.params.id,
    actor: req.user,
    data: req.validated.body,
  });

  return successResponse(res, {
    message: 'Incident status updated successfully',
    data: { incident: toIncidentDetail(incident) },
  });
});

/**
 * POST /api/v1/incidents/:id/resolve
 */
export const resolveIncident = asyncHandler(async (req, res) => {
  const incident = await resolveIncidentService({
    incidentId: req.validated.params.id,
    actor: req.user,
    data: req.validated.body,
  });

  return successResponse(res, {
    message: 'Incident resolved successfully',
    data: { incident: toIncidentDetail(incident) },
  });
});

/**
 * POST /api/v1/incidents/:id/reopen
 */
export const reopenIncident = asyncHandler(async (req, res) => {
  const incident = await reopenIncidentService({
    incidentId: req.validated.params.id,
    actor: req.user,
    data: req.validated.body,
  });

  return successResponse(res, {
    message: 'Incident reopened successfully',
    data: { incident: toIncidentDetail(incident) },
  });
});

/**
 * POST /api/v1/incidents/:id/comments
 */
export const addComment = asyncHandler(async (req, res) => {
  const activity = await addIncidentComment({
    incidentId: req.validated.params.id,
    actor: req.user,
    data: req.validated.body,
  });

  return successResponse(res, {
    statusCode: CREATED_STATUS,
    message: 'Comment added successfully',
    data: { activity: toActivityResponse(activity) },
  });
});

/**
 * GET /api/v1/incidents/:id/activities
 */
export const listActivities = asyncHandler(async (req, res) => {
  const { page, limit } = req.validated.query;
  const { activities, pagination } = await listIncidentActivities(req.validated.params.id, {
    page,
    limit,
  });

  return successResponse(res, {
    message: 'Incident activity retrieved successfully',
    data: {
      activities: activities.map(toActivityResponse),
      pagination,
    },
  });
});

export default {
  createIncident,
  listIncidents,
  getIncident,
  updateIncident,
  updateIncidentAssignee,
  updateIncidentPriority,
  updateIncidentStatus,
  resolveIncident,
  reopenIncident,
  addComment,
  listActivities,
};
