import { z } from 'zod';
import {
  DEFAULT_INCIDENT_PRIORITY,
  INCIDENT_CATEGORY_VALUES,
  INCIDENT_PAGINATION,
  INCIDENT_PRIORITY_VALUES,
  INCIDENT_REOPEN_REASON_MAX_LENGTH,
  INCIDENT_STATUS_VALUES,
  INCIDENT_VALIDATION_LIMITS,
} from '../constants/incident.constants.js';
const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SEARCH_MAX_LENGTH = 100;
const LIST_SORT_FIELDS = Object.freeze(['createdAt', 'updatedAt', 'priority']);
const LIST_SORT_ORDERS = Object.freeze(['asc', 'desc']);
const EDITABLE_INCIDENT_FIELDS = Object.freeze([
  'title',
  'description',
  'category',
  'affectedService',
]);

const objectIdSchema = z
  .string({ error: 'A valid identifier is required' })
  .regex(OBJECT_ID_PATTERN, 'Identifier must be a valid MongoDB ObjectId')
  .toLowerCase();

const nullableObjectIdSchema = z.union([objectIdSchema, z.null()], {
  error: 'Assigned user must be a valid user ID or null',
});

const versionSchema = z
  .number({ error: 'Version is required' })
  .int('Version must be an integer')
  .min(0, 'Version must be a non-negative integer');

const titleSchema = z
  .string({ error: 'Title is required' })
  .trim()
  .min(
    INCIDENT_VALIDATION_LIMITS.TITLE_MIN_LENGTH,
    `Title must be at least ${INCIDENT_VALIDATION_LIMITS.TITLE_MIN_LENGTH} characters`
  )
  .max(
    INCIDENT_VALIDATION_LIMITS.TITLE_MAX_LENGTH,
    `Title must be at most ${INCIDENT_VALIDATION_LIMITS.TITLE_MAX_LENGTH} characters`
  );

const descriptionSchema = z
  .string({ error: 'Description is required' })
  .trim()
  .min(
    INCIDENT_VALIDATION_LIMITS.DESCRIPTION_MIN_LENGTH,
    `Description must be at least ${INCIDENT_VALIDATION_LIMITS.DESCRIPTION_MIN_LENGTH} characters`
  )
  .max(
    INCIDENT_VALIDATION_LIMITS.DESCRIPTION_MAX_LENGTH,
    `Description must be at most ${INCIDENT_VALIDATION_LIMITS.DESCRIPTION_MAX_LENGTH} characters`
  );

const categorySchema = z.enum(INCIDENT_CATEGORY_VALUES, {
  error: `Category must be one of: ${INCIDENT_CATEGORY_VALUES.join(', ')}`,
});

const affectedServiceSchema = z
  .string({ error: 'Affected service is required' })
  .trim()
  .min(1, 'Affected service is required')
  .max(
    INCIDENT_VALIDATION_LIMITS.AFFECTED_SERVICE_MAX_LENGTH,
    `Affected service must be at most ${INCIDENT_VALIDATION_LIMITS.AFFECTED_SERVICE_MAX_LENGTH} characters`
  );

const prioritySchema = z.enum(INCIDENT_PRIORITY_VALUES, {
  error: `Priority must be one of: ${INCIDENT_PRIORITY_VALUES.join(', ')}`,
});

const statusSchema = z.enum(INCIDENT_STATUS_VALUES, {
  error: `Status must be one of: ${INCIDENT_STATUS_VALUES.join(', ')}`,
});

function isValidUtcCalendarDate(value) {
  if (!DATE_ONLY_PATTERN.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const dateOnlySchema = z
  .string({ error: 'Date must use YYYY-MM-DD format' })
  .refine(isValidUtcCalendarDate, 'Date must be a real UTC calendar date in YYYY-MM-DD format');

const searchSchema = z
  .string({ error: 'Search must be a string' })
  .trim()
  .min(1, 'Search must be at least 1 character')
  .refine((value) => !value.includes('\0'), 'Search cannot contain a null character')
  .max(SEARCH_MAX_LENGTH, 'Search must be at most 100 characters');

const assignedToFilterSchema = z
  .string({ error: 'assignedTo must be a user ID, me or unassigned' })
  .refine(
    (value) => value === 'me' || value === 'unassigned' || OBJECT_ID_PATTERN.test(value),
    'assignedTo must be a user ID, me or unassigned'
  );

const reportedByFilterSchema = z
  .string({ error: 'reportedBy must be a user ID or me' })
  .refine(
    (value) => value === 'me' || OBJECT_ID_PATTERN.test(value),
    'reportedBy must be a user ID or me'
  );

const sortBySchema = z.enum(LIST_SORT_FIELDS, {
  error: `sortBy must be one of: ${LIST_SORT_FIELDS.join(', ')}`,
});

const orderSchema = z.enum(LIST_SORT_ORDERS, {
  error: `order must be one of: ${LIST_SORT_ORDERS.join(', ')}`,
});

function paginationQuerySchema(defaultLimit) {
  const positiveInteger = z
    .string({ error: 'Provide a single positive integer' })
    .regex(/^[1-9][0-9]*$/, 'Provide a single positive integer')
    .transform(Number);
  return z
    .object({
      page: positiveInteger
        .pipe(z.int().max(Math.floor(Number.MAX_SAFE_INTEGER / INCIDENT_PAGINATION.MAX_LIMIT)))
        .default(INCIDENT_PAGINATION.DEFAULT_PAGE),
      limit: positiveInteger.pipe(z.int().max(INCIDENT_PAGINATION.MAX_LIMIT)).default(defaultLimit),
    })
    .strict();
}

export const incidentIdParamsSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const createIncidentSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema,
    category: categorySchema,
    affectedService: affectedServiceSchema,
    priority: prioritySchema.default(DEFAULT_INCIDENT_PRIORITY),
    assignedTo: nullableObjectIdSchema.optional().default(null),
  })
  .strict();

export const listIncidentsQuerySchema = z
  .object({
    ...paginationQuerySchema(INCIDENT_PAGINATION.DEFAULT_LIST_LIMIT).shape,
    cursor: z
      .union([
        z.literal('start'),
        z
          .string()
          .max(64)
          .regex(
            /^(createdAt|updatedAt|priority)\.(asc|desc)\.(P[1-4]|[0-9]{1,15})\.[a-f0-9]{24}$/
          ),
      ])
      .optional(),
    search: searchSchema.optional(),
    status: statusSchema.optional(),
    priority: prioritySchema.optional(),
    category: categorySchema.optional(),
    assignedTo: assignedToFilterSchema.optional(),
    reportedBy: reportedByFilterSchema.optional(),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
    sortBy: sortBySchema.optional(),
    order: orderSchema.optional(),
  })
  .strict()
  .refine(
    ({ cursor, page, sortBy = 'createdAt', order = 'desc' }) => {
      if (!cursor) return true;
      if (page !== 1) return false;
      if (cursor === 'start') return true;
      const [field, direction, value] = cursor.split('.');
      return (
        field === sortBy &&
        direction === order &&
        (field === 'priority'
          ? INCIDENT_PRIORITY_VALUES.includes(value)
          : Number.isFinite(Number(value)))
      );
    },
    { message: 'Use page 1 and the original sort for cursor pagination', path: ['cursor'] }
  )
  .refine((data) => !(data.from && data.to && data.from > data.to), {
    message: 'End date must not be earlier than start date',
    path: ['to'],
  });

export const activityQuerySchema = paginationQuerySchema(
  INCIDENT_PAGINATION.DEFAULT_ACTIVITY_LIMIT
);

export const updateIncidentSchema = z
  .object({
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    category: categorySchema.optional(),
    affectedService: affectedServiceSchema.optional(),
    version: versionSchema,
  })
  .strict()
  .refine((data) => EDITABLE_INCIDENT_FIELDS.some((field) => data[field] !== undefined), {
    message: 'At least one editable field is required',
    path: [],
  });

export const updateAssigneeSchema = z
  .object({
    assignedTo: nullableObjectIdSchema,
    version: versionSchema,
  })
  .strict();

export const updatePrioritySchema = z
  .object({
    priority: prioritySchema,
    version: versionSchema,
  })
  .strict();

export const updateStatusSchema = z
  .object({
    status: statusSchema,
    version: versionSchema,
  })
  .strict();

export const resolveIncidentSchema = z
  .object({
    resolutionNotes: z
      .string({ error: 'Resolution notes are required' })
      .trim()
      .min(1, 'Resolution notes are required')
      .max(
        INCIDENT_VALIDATION_LIMITS.RESOLUTION_NOTES_MAX_LENGTH,
        `Resolution notes must be at most ${INCIDENT_VALIDATION_LIMITS.RESOLUTION_NOTES_MAX_LENGTH} characters`
      ),
    version: versionSchema,
  })
  .strict();

export const reopenIncidentSchema = z
  .object({
    reason: z
      .string({ error: 'Reopen reason is required' })
      .trim()
      .min(1, 'Reopen reason is required')
      .max(
        INCIDENT_REOPEN_REASON_MAX_LENGTH,
        `Reopen reason must be at most ${INCIDENT_REOPEN_REASON_MAX_LENGTH} characters`
      ),
    version: versionSchema,
    assignedTo: nullableObjectIdSchema.optional(),
  })
  .strict();

export const addCommentSchema = z
  .object({
    message: z
      .string({ error: 'Comment message is required' })
      .trim()
      .min(1, 'Comment message is required')
      .max(
        INCIDENT_VALIDATION_LIMITS.ACTIVITY_MESSAGE_MAX_LENGTH,
        `Comment must be at most ${INCIDENT_VALIDATION_LIMITS.ACTIVITY_MESSAGE_MAX_LENGTH} characters`
      ),
  })
  .strict();

export const updateIncidentAssigneeSchema = updateAssigneeSchema;
export const updateIncidentPrioritySchema = updatePrioritySchema;
export const updateIncidentStatusSchema = updateStatusSchema;
