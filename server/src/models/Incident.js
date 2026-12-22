import mongoose from 'mongoose';
import {
  DEFAULT_INCIDENT_PRIORITY,
  DEFAULT_INCIDENT_STATUS,
  INCIDENT_CATEGORY_VALUES,
  INCIDENT_NUMBER_PATTERN,
  INCIDENT_PRIORITY_VALUES,
  INCIDENT_STATUSES,
  INCIDENT_STATUS_VALUES,
  INCIDENT_VALIDATION_LIMITS,
} from '../constants/incident.constants.js';

const { ObjectId } = mongoose.Schema.Types;

// Use document saves for transitions. Query validators cannot see the whole incident.
function isResolved() {
  return this.status === INCIDENT_STATUSES.RESOLVED;
}

const incidentSchema = new mongoose.Schema(
  {
    incidentNumber: {
      type: String,
      required: [true, 'Incident number is required'],
      unique: true,
      immutable: true,
      trim: true,
      match: [INCIDENT_NUMBER_PATTERN, 'Incident number must follow the format INC-0001'],
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [
        INCIDENT_VALIDATION_LIMITS.TITLE_MIN_LENGTH,
        `Title must be at least ${INCIDENT_VALIDATION_LIMITS.TITLE_MIN_LENGTH} characters`,
      ],
      maxlength: [
        INCIDENT_VALIDATION_LIMITS.TITLE_MAX_LENGTH,
        `Title must be at most ${INCIDENT_VALIDATION_LIMITS.TITLE_MAX_LENGTH} characters`,
      ],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [
        INCIDENT_VALIDATION_LIMITS.DESCRIPTION_MIN_LENGTH,
        `Description must be at least ${INCIDENT_VALIDATION_LIMITS.DESCRIPTION_MIN_LENGTH} characters`,
      ],
      maxlength: [
        INCIDENT_VALIDATION_LIMITS.DESCRIPTION_MAX_LENGTH,
        `Description must be at most ${INCIDENT_VALIDATION_LIMITS.DESCRIPTION_MAX_LENGTH} characters`,
      ],
    },
    priority: {
      type: String,
      required: [true, 'Priority is required'],
      enum: {
        values: INCIDENT_PRIORITY_VALUES,
        message: `Priority must be one of: ${INCIDENT_PRIORITY_VALUES.join(', ')}`,
      },
      default: DEFAULT_INCIDENT_PRIORITY,
    },
    status: {
      type: String,
      required: [true, 'Status is required'],
      enum: {
        values: INCIDENT_STATUS_VALUES,
        message: `Status must be one of: ${INCIDENT_STATUS_VALUES.join(', ')}`,
      },
      default: DEFAULT_INCIDENT_STATUS,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: {
        values: INCIDENT_CATEGORY_VALUES,
        message: `Category must be one of: ${INCIDENT_CATEGORY_VALUES.join(', ')}`,
      },
    },
    affectedService: {
      type: String,
      required: [true, 'Affected service is required'],
      trim: true,
      maxlength: [
        INCIDENT_VALIDATION_LIMITS.AFFECTED_SERVICE_MAX_LENGTH,
        `Affected service must be at most ${INCIDENT_VALIDATION_LIMITS.AFFECTED_SERVICE_MAX_LENGTH} characters`,
      ],
    },
    reportedBy: {
      type: ObjectId,
      ref: 'User',
      required: [true, 'Reporter is required'],
      immutable: true,
    },
    assignedTo: {
      type: ObjectId,
      ref: 'User',
      default: null,
    },
    resolutionNotes: {
      type: String,
      trim: true,
      default: '',
      required: [isResolved, 'Resolution notes are required when status is resolved'],
      validate: {
        validator(value) {
          return isResolved.call(this) || !value;
        },
        message: 'Resolution notes must be empty when status is not resolved',
      },
      maxlength: [
        INCIDENT_VALIDATION_LIMITS.RESOLUTION_NOTES_MAX_LENGTH,
        `Resolution notes must be at most ${INCIDENT_VALIDATION_LIMITS.RESOLUTION_NOTES_MAX_LENGTH} characters`,
      ],
    },
    resolvedAt: {
      type: Date,
      required: [isResolved, 'Resolution date is required when status is resolved'],
      validate: [
        {
          validator(value) {
            return isResolved.call(this) || value === null || value === undefined;
          },
          message: 'Resolution date must be null when status is not resolved',
        },
        {
          validator(value) {
            return !value || !this.createdAt || value >= this.createdAt;
          },
          message: 'Resolution date must not be earlier than the incident creation date',
        },
      ],
      default: null,
    },
    resolvedBy: {
      required: [isResolved, 'Resolver is required when status is resolved'],
      validate: {
        validator(value) {
          return isResolved.call(this) || value === null || value === undefined;
        },
        message: 'Resolver must be null when status is not resolved',
      },
      type: ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    collection: 'incidents',
    timestamps: true,
    strict: true,
    optimisticConcurrency: true,
  }
);

// Unique incidentNumber index comes from the field definition above.
incidentSchema.index({ createdAt: -1, _id: -1 }, { name: 'recent_incidents' });
incidentSchema.index(
  { status: 1, priority: 1, createdAt: -1, _id: -1 },
  { name: 'incidents_by_status_priority' }
);
incidentSchema.index({ assignedTo: 1, createdAt: -1, _id: -1 }, { name: 'incidents_by_assignee' });
incidentSchema.index(
  { title: 'text', description: 'text' },
  {
    name: 'incident_text_search',
    weights: { title: 10, description: 3 },
  }
);

const Incident = mongoose.model('Incident', incidentSchema);

export default Incident;
