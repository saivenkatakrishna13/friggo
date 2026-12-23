import { Router } from 'express';
import {
  addComment,
  createIncident,
  getIncident,
  listActivities,
  listIncidents,
  reopenIncident,
  resolveIncident,
  updateIncident,
  updateIncidentAssignee,
  updateIncidentPriority,
  updateIncidentStatus,
} from '../controllers/incident.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import {
  activityQuerySchema,
  addCommentSchema,
  createIncidentSchema,
  incidentIdParamsSchema,
  listIncidentsQuerySchema,
  reopenIncidentSchema,
  resolveIncidentSchema,
  updateAssigneeSchema,
  updateIncidentSchema,
  updatePrioritySchema,
  updateStatusSchema,
} from '../validators/incident.validators.js';

const router = Router();

// Every incident endpoint requires a valid Bearer token.
router.use(authenticate);

router.post('/', validate({ body: createIncidentSchema }), createIncident);
router.get('/', validate({ query: listIncidentsQuerySchema }), listIncidents);

router.get(
  '/:id/activities',
  validate({ params: incidentIdParamsSchema, query: activityQuerySchema }),
  listActivities
);
router.post(
  '/:id/comments',
  validate({ params: incidentIdParamsSchema, body: addCommentSchema }),
  addComment
);
router.post(
  '/:id/resolve',
  validate({ params: incidentIdParamsSchema, body: resolveIncidentSchema }),
  resolveIncident
);
router.post(
  '/:id/reopen',
  validate({ params: incidentIdParamsSchema, body: reopenIncidentSchema }),
  reopenIncident
);
router.patch(
  '/:id/assignee',
  validate({ params: incidentIdParamsSchema, body: updateAssigneeSchema }),
  updateIncidentAssignee
);
router.patch(
  '/:id/priority',
  validate({ params: incidentIdParamsSchema, body: updatePrioritySchema }),
  updateIncidentPriority
);
router.patch(
  '/:id/status',
  validate({ params: incidentIdParamsSchema, body: updateStatusSchema }),
  updateIncidentStatus
);
router.patch(
  '/:id',
  validate({ params: incidentIdParamsSchema, body: updateIncidentSchema }),
  updateIncident
);
router.get('/:id', validate({ params: incidentIdParamsSchema }), getIncident);

export default router;
