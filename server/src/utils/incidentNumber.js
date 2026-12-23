import Counter from '../models/Counter.js';

const INCIDENT_COUNTER_ID = 'incident';
const MINIMUM_DIGITS = 4;

/**
 * Format a positive sequence value as an incident number, e.g. INC-0001.
 */
export function formatIncidentNumber(sequence) {
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new RangeError('Incident sequence must be a positive safe integer');
  }

  return `INC-${String(sequence).padStart(MINIMUM_DIGITS, '0')}`;
}

/**
 * Atomically increment the incident counter and return the next incident
 * number. The increment uses findOneAndUpdate with $inc and upsert, so two
 * concurrent requests always receive different values. Sequence gaps are
 * possible when a transaction is aborted, and gapless numbering is not promised.
 */
export async function generateIncidentNumber(session) {
  const options = { new: true, upsert: true, setDefaultsOnInsert: false };
  if (session) {
    options.session = session;
  }

  const counter = await Counter.findOneAndUpdate(
    { _id: INCIDENT_COUNTER_ID },
    { $inc: { seq: 1 } },
    options
  ).lean();

  const sequence = counter?.seq;

  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new Error('Incident counter returned an invalid sequence value');
  }

  return formatIncidentNumber(sequence);
}

export default { formatIncidentNumber, generateIncidentNumber };
