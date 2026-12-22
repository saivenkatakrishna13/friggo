import mongoose from 'mongoose';
import {
  INCIDENT_ACTIVITY_ACTION_VALUES,
  INCIDENT_CHANGE_FIELD_VALUES,
  INCIDENT_VALIDATION_LIMITS,
} from '../constants/incident.constants.js';

const { ObjectId } = mongoose.Schema.Types;

const changeSchema = new mongoose.Schema(
  {
    field: {
      type: String,
      required: [true, 'Change field is required'],
      enum: {
        values: INCIDENT_CHANGE_FIELD_VALUES,
        message: `Change field must be one of: ${INCIDENT_CHANGE_FIELD_VALUES.join(', ')}`,
      },
    },
    previousValue: {
      type: String,
      default: null,
      maxlength: [
        INCIDENT_VALIDATION_LIMITS.ACTIVITY_CHANGE_VALUE_MAX_LENGTH,
        `Previous value must be at most ${INCIDENT_VALIDATION_LIMITS.ACTIVITY_CHANGE_VALUE_MAX_LENGTH} characters`,
      ],
    },
    newValue: {
      type: String,
      default: null,
      maxlength: [
        INCIDENT_VALIDATION_LIMITS.ACTIVITY_CHANGE_VALUE_MAX_LENGTH,
        `New value must be at most ${INCIDENT_VALIDATION_LIMITS.ACTIVITY_CHANGE_VALUE_MAX_LENGTH} characters`,
      ],
    },
  },
  {
    _id: false,
    strict: true,
  }
);

/**
 * Append-only history of actions performed on an incident.
 *
 * Append-only behavior is not enforced by model middleware. Future services
 * and authorization rules must block updates and deletes of activity records.
 */
const incidentActivitySchema = new mongoose.Schema(
  {
    incident: {
      type: ObjectId,
      ref: 'Incident',
      required: [true, 'Incident is required'],
      immutable: true,
    },
    actor: {
      type: ObjectId,
      ref: 'User',
      required: [true, 'Actor is required'],
      immutable: true,
    },
    action: {
      type: String,
      required: [true, 'Action is required'],
      enum: {
        values: INCIDENT_ACTIVITY_ACTION_VALUES,
        message: `Action must be one of: ${INCIDENT_ACTIVITY_ACTION_VALUES.join(', ')}`,
      },
    },
    message: {
      type: String,
      required: [true, 'Message is required'],
      trim: true,
      maxlength: [
        INCIDENT_VALIDATION_LIMITS.ACTIVITY_MESSAGE_MAX_LENGTH,
        `Message must be at most ${INCIDENT_VALIDATION_LIMITS.ACTIVITY_MESSAGE_MAX_LENGTH} characters`,
      ],
    },
    changes: {
      type: [changeSchema],
      default: () => [],
      validate: {
        validator: (changes) =>
          Array.isArray(changes) &&
          changes.length <= INCIDENT_VALIDATION_LIMITS.ACTIVITY_CHANGES_MAX_LENGTH,
        message: `Changes must contain at most ${INCIDENT_VALIDATION_LIMITS.ACTIVITY_CHANGES_MAX_LENGTH} entries`,
      },
    },
  },
  {
    collection: 'incidentactivities',
    strict: true,
    timestamps: { createdAt: true, updatedAt: false },
  }
);

incidentActivitySchema.index(
  { incident: 1, createdAt: -1, _id: -1 },
  { name: 'incident_activity_timeline' }
);

const IncidentActivity = mongoose.model('IncidentActivity', incidentActivitySchema);

export default IncidentActivity;
