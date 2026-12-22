import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import User from '../src/models/User.js';
import Incident from '../src/models/Incident.js';
import IncidentActivity from '../src/models/IncidentActivity.js';
import { hashPassword } from '../src/utils/password.js';
import { USER_ROLES } from '../src/constants/user.constants.js';
import { INCIDENT_ACTIVITY_ACTIONS } from '../src/constants/incident.constants.js';

const { ObjectId } = mongoose.Types;
const VALID_RESOLUTION_NOTES =
  'Payment gateway connection pool was exhausted and has been resized.';
const VALID_DESCRIPTION = 'Users cannot complete checkout because the payment gateway returns 503.';

let validPasswordHash;

before(async () => {
  validPasswordHash = await hashPassword('FixturePassword!123');
});

function newObjectId() {
  return new ObjectId();
}

function buildUser(overrides = {}) {
  return new User({
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    passwordHash: validPasswordHash,
    ...overrides,
  });
}

function buildIncident(overrides = {}) {
  return new Incident({
    incidentNumber: 'INC-0001',
    title: 'Payment gateway outage',
    description: VALID_DESCRIPTION,
    category: 'application',
    affectedService: 'Payment Gateway',
    reportedBy: newObjectId(),
    ...overrides,
  });
}

function buildResolvedIncident(overrides = {}) {
  return buildIncident({
    status: 'resolved',
    resolutionNotes: VALID_RESOLUTION_NOTES,
    resolvedAt: new Date(),
    resolvedBy: newObjectId(),
    ...overrides,
  });
}

function buildActivity(overrides = {}) {
  return new IncidentActivity({
    incident: newObjectId(),
    actor: newObjectId(),
    action: 'incident_created',
    message: 'Incident created.',
    ...overrides,
  });
}

async function assertValid(document) {
  await document.validate();
}

async function assertInvalidField(document, field, messagePattern) {
  await assert.rejects(document.validate(), (error) => {
    const fieldError = error.errors?.[field];
    assert.ok(
      fieldError,
      `Expected a validation error for "${field}", got: ${Object.keys(error.errors ?? {}).join(', ')}`
    );

    if (messagePattern) {
      assert.match(fieldError.message, messagePattern);
    }

    return true;
  });
}

function findIndex(schema, expectedFields) {
  return schema
    .indexes()
    .find(([fields]) =>
      Object.entries(expectedFields).every(([key, value]) => fields[key] === value)
    );
}

// ---------------------------------------------------------------------------
// User model
// ---------------------------------------------------------------------------

test('User: a valid user passes validation', async () => {
  await assertValid(buildUser());
});

test('User: required fields are enforced', async () => {
  await assertInvalidField(buildUser({ name: undefined }), 'name');
  await assertInvalidField(buildUser({ email: undefined }), 'email');
  await assertInvalidField(buildUser({ passwordHash: undefined }), 'passwordHash');
});

test('User: name length limits and whitespace-only values are enforced', async () => {
  await assertInvalidField(buildUser({ name: 'A' }), 'name');
  await assertInvalidField(buildUser({ name: 'A'.repeat(61) }), 'name');
  await assertInvalidField(buildUser({ name: '   ' }), 'name');
  await assertValid(buildUser({ name: 'A'.repeat(60) }));
});

test('User: name is trimmed and supports Unicode', async () => {
  const user = buildUser({ name: '  José Álvarez  ' });

  assert.equal(user.name, 'José Álvarez');
  await assertValid(user);
});

test('User: email format, length and normalization are enforced', async () => {
  await assertInvalidField(buildUser({ email: 'not-an-email' }), 'email');
  await assertInvalidField(buildUser({ email: `${'a'.repeat(245)}@example.com` }), 'email');

  const user = buildUser({ email: '  Ada.Lovelace@Example.COM  ' });
  assert.equal(user.email, 'ada.lovelace@example.com');
  await assertValid(user);
});

test('User: passwordHash rejects plaintext and accepts a bcrypt hash', async () => {
  await assertInvalidField(buildUser({ passwordHash: 'PlaintextPassword123!' }), 'passwordHash');
  await assertValid(buildUser({ passwordHash: validPasswordHash }));
});

test('User: role defaults to engineer and enforces supported roles', async () => {
  const defaultUser = buildUser();
  assert.equal(defaultUser.role, USER_ROLES.ENGINEER);
  await assertValid(defaultUser);

  await assertValid(buildUser({ role: USER_ROLES.ADMIN }));
  await assertInvalidField(buildUser({ role: 'superadmin' }), 'role');
});

test('User: isActive defaults to true', async () => {
  const user = buildUser();
  assert.equal(user.isActive, true);
  await assertValid(buildUser({ isActive: false }));
});

test('User: passwordHash is excluded from toJSON, toObject and JSON.stringify', () => {
  const user = buildUser();

  const json = user.toJSON();
  const object = user.toObject();
  const serialized = JSON.stringify(user);

  assert.equal(Object.hasOwn(json, 'passwordHash'), false);
  assert.equal(Object.hasOwn(object, 'passwordHash'), false);
  assert.equal(serialized.includes('passwordHash'), false);
  assert.equal(serialized.includes(validPasswordHash), false);
});

test('User: passwordHash stays hidden when present on a hydrated document', () => {
  const hydrated = User.hydrate({
    _id: newObjectId(),
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    passwordHash: validPasswordHash,
    role: USER_ROLES.ENGINEER,
    isActive: true,
  });

  assert.equal(hydrated.passwordHash, validPasswordHash);
  assert.equal(Object.hasOwn(hydrated.toJSON(), 'passwordHash'), false);
  assert.equal(Object.hasOwn(hydrated.toObject(), 'passwordHash'), false);
});

test('User: passwordHash uses select: false', () => {
  assert.equal(User.schema.path('passwordHash').options.select, false);
});

test('User: unique email index is declared once', () => {
  const emailIndexes = User.schema
    .indexes()
    .filter(([fields]) => Object.keys(fields).length === 1 && fields.email === 1);

  assert.equal(emailIndexes.length, 1);
  assert.equal(emailIndexes[0][1].unique, true);
});

test('User: timestamps and strict schema are configured', () => {
  assert.equal(User.schema.options.timestamps, true);
  assert.equal(User.schema.options.strict, true);
});

test('User: plaintext password fields are not defined in the schema', () => {
  assert.equal(User.schema.path('password'), undefined);
  assert.equal(User.schema.path('confirmPassword'), undefined);
  assert.equal(User.schema.path('passwordHash').options.select, false);

  const user = buildUser({ password: 'PlaintextPassword123!' });
  assert.equal(Object.hasOwn(user.toObject(), 'password'), false);
});

// ---------------------------------------------------------------------------
// Incident model
// ---------------------------------------------------------------------------

test('Incident: a valid incident passes validation with defaults', async () => {
  const incident = buildIncident();

  assert.equal(incident.status, 'reported');
  assert.equal(incident.priority, 'P3');
  assert.equal(incident.assignedTo, null);
  assert.equal(incident.resolutionNotes, '');
  assert.equal(incident.resolvedAt, null);
  assert.equal(incident.resolvedBy, null);

  await assertValid(incident);
});

test('Incident: incidentNumber is required and format-validated', async () => {
  await assertInvalidField(buildIncident({ incidentNumber: undefined }), 'incidentNumber');

  for (const invalid of ['INC-1', 'INC-ABC', '1234', 'INCIDENT-001', 'inc-0001', 'INC-0001A']) {
    await assertInvalidField(
      buildIncident({ incidentNumber: invalid }),
      'incidentNumber',
      /INC-0001/
    );
  }
});

test('Incident: valid incident numbers are accepted', async () => {
  for (const valid of ['INC-0001', 'INC-0002', 'INC-0142', 'INC-1000', 'INC-10000', 'INC-123456']) {
    await assertValid(buildIncident({ incidentNumber: valid }));
  }
});

test('Incident: incidentNumber and reportedBy are immutable', () => {
  assert.equal(Incident.schema.path('incidentNumber').options.immutable, true);
  assert.equal(Incident.schema.path('reportedBy').options.immutable, true);
});

test('Incident: title is required, bounded and trimmed', async () => {
  await assertInvalidField(buildIncident({ title: undefined }), 'title');
  await assertInvalidField(buildIncident({ title: 'Fix!' }), 'title');
  await assertInvalidField(buildIncident({ title: 'A'.repeat(151) }), 'title');
  await assertInvalidField(buildIncident({ title: '   ' }), 'title');
  await assertValid(buildIncident({ title: 'A'.repeat(150) }));

  const incident = buildIncident({ title: '  Payment gateway outage  ' });
  assert.equal(incident.title, 'Payment gateway outage');
});

test('Incident: description is required, bounded and supports multiline text', async () => {
  await assertInvalidField(buildIncident({ description: undefined }), 'description');
  await assertInvalidField(buildIncident({ description: 'Too short' }), 'description');
  await assertInvalidField(buildIncident({ description: 'A'.repeat(5001) }), 'description');
  await assertValid(buildIncident({ description: 'A'.repeat(5000) }));
  await assertValid(
    buildIncident({
      description: 'Line one describes the failure.\nLine two describes the impact.',
    })
  );
});

test('Incident: priority defaults to P3 and accepts all supported values', async () => {
  assert.equal(buildIncident().priority, 'P3');

  for (const priority of ['P1', 'P2', 'P3', 'P4']) {
    await assertValid(buildIncident({ priority }));
  }

  await assertInvalidField(buildIncident({ priority: 'P5' }), 'priority');
});

test('Incident: status defaults to reported and accepts all supported values', async () => {
  assert.equal(buildIncident().status, 'reported');

  for (const status of ['reported', 'investigating', 'monitoring']) {
    await assertValid(buildIncident({ status }));
  }

  await assertValid(buildResolvedIncident());
  await assertInvalidField(buildIncident({ status: 'closed' }), 'status');
});

test('Incident: category is required and restricted to supported values', async () => {
  await assertInvalidField(buildIncident({ category: undefined }), 'category');
  await assertInvalidField(buildIncident({ category: 'frontend' }), 'category');

  for (const category of [
    'infrastructure',
    'application',
    'database',
    'network',
    'security',
    'other',
  ]) {
    await assertValid(buildIncident({ category }));
  }
});

test('Incident: affectedService is required, trimmed and bounded', async () => {
  await assertInvalidField(buildIncident({ affectedService: undefined }), 'affectedService');
  await assertInvalidField(buildIncident({ affectedService: '   ' }), 'affectedService');
  await assertInvalidField(buildIncident({ affectedService: 'A'.repeat(101) }), 'affectedService');
  await assertValid(buildIncident({ affectedService: 'A'.repeat(100) }));

  const incident = buildIncident({ affectedService: '  Payment Gateway  ' });
  assert.equal(incident.affectedService, 'Payment Gateway');
});

test('Incident: reportedBy is required and must be a valid ObjectId', async () => {
  await assertInvalidField(buildIncident({ reportedBy: undefined }), 'reportedBy');
  await assertInvalidField(buildIncident({ reportedBy: 'not-an-object-id' }), 'reportedBy');
  await assertValid(buildIncident({ reportedBy: newObjectId() }));
});

test('Incident: assignedTo is optional and must be a valid ObjectId', async () => {
  assert.equal(buildIncident().assignedTo, null);
  await assertValid(buildIncident({ assignedTo: newObjectId() }));
  await assertInvalidField(buildIncident({ assignedTo: 'not-an-object-id' }), 'assignedTo');
});

test('Incident: synchronous validation enforces all resolution fields', () => {
  const incomplete = buildIncident({ status: 'resolved', resolutionNotes: '   ' });
  const fields = ['resolutionNotes', 'resolvedAt', 'resolvedBy'];
  assert.deepEqual(Object.keys(incomplete.validateSync().errors).sort(), fields);
  const incident = buildResolvedIncident();
  assert.equal(incident.validateSync(), undefined);
  incident.status = 'investigating';
  assert.deepEqual(Object.keys(incident.validateSync().errors).sort(), fields);
  incident.set({ resolutionNotes: '', resolvedAt: null, resolvedBy: null });
  assert.equal(incident.validateSync(), undefined);
});

test('Incident: synchronous validation rejects resolution before creation', () => {
  const incident = buildResolvedIncident({ createdAt: new Date(2000), resolvedAt: new Date(1000) });
  assert.match(incident.validateSync().errors.resolvedAt.message, /earlier/);
});

test('Incident: reopening a loaded incident requires clearing resolution data', async () => {
  const incident = Incident.hydrate(buildResolvedIncident().toObject());
  incident.status = 'investigating';
  await assertInvalidField(incident, 'resolvedAt');
});

test('Incident: resolved status requires notes, resolvedAt and resolvedBy', async () => {
  await assertInvalidField(
    buildResolvedIncident({ resolutionNotes: '' }),
    'resolutionNotes',
    /required/
  );
  await assertInvalidField(
    buildResolvedIncident({ resolutionNotes: '   ' }),
    'resolutionNotes',
    /required/
  );
  await assertInvalidField(buildResolvedIncident({ resolvedAt: null }), 'resolvedAt', /required/);
  await assertInvalidField(buildResolvedIncident({ resolvedBy: null }), 'resolvedBy', /required/);
  await assertInvalidField(buildResolvedIncident({ resolvedBy: 'not-an-object-id' }), 'resolvedBy');
});

test('Incident: resolvedAt must be a valid date', async () => {
  await assertInvalidField(
    buildResolvedIncident({ resolvedAt: new Date('invalid') }),
    'resolvedAt'
  );
  await assertInvalidField(buildResolvedIncident({ resolvedAt: 'not-a-date' }), 'resolvedAt');
});

test('Incident: resolvedAt cannot be earlier than createdAt when available', async () => {
  const createdAt = new Date('2026-01-10T10:00:00.000Z');
  const earlier = new Date('2026-01-09T10:00:00.000Z');

  await assertInvalidField(
    buildResolvedIncident({ createdAt, resolvedAt: earlier }),
    'resolvedAt',
    /earlier/
  );
  await assertValid(buildResolvedIncident({ createdAt, resolvedAt: createdAt }));
});

test('Incident: active statuses reject resolution fields', async () => {
  for (const status of ['reported', 'investigating', 'monitoring']) {
    await assertInvalidField(
      buildIncident({ status, resolutionNotes: 'Notes are not allowed' }),
      'resolutionNotes'
    );
    await assertInvalidField(buildIncident({ status, resolvedAt: new Date() }), 'resolvedAt');
    await assertInvalidField(buildIncident({ status, resolvedBy: newObjectId() }), 'resolvedBy');
  }
});

test('Incident: a reopened incident with cleared resolution fields passes', async () => {
  await assertValid(
    buildIncident({
      status: 'investigating',
      resolutionNotes: '',
      resolvedAt: null,
      resolvedBy: null,
    })
  );
});

test('Incident: resolutionNotes length is bounded', async () => {
  await assertValid(buildResolvedIncident({ resolutionNotes: 'A'.repeat(3000) }));
  await assertInvalidField(
    buildResolvedIncident({ resolutionNotes: 'A'.repeat(3001) }),
    'resolutionNotes'
  );
});

test('Incident: optimistic concurrency, timestamps and strict schema are configured', () => {
  assert.equal(Incident.schema.options.optimisticConcurrency, true);
  assert.equal(Incident.schema.options.timestamps, true);
  assert.equal(Incident.schema.options.strict, true);
});

test('Incident: required indexes are declared', () => {
  const uniqueness = Incident.schema
    .indexes()
    .filter(([fields]) => Object.keys(fields).length === 1 && fields.incidentNumber === 1);

  assert.equal(uniqueness.length, 1);
  assert.equal(uniqueness[0][1].unique, true);

  assert.ok(findIndex(Incident.schema, { createdAt: -1, _id: -1 }));
  assert.ok(findIndex(Incident.schema, { status: 1, priority: 1, createdAt: -1, _id: -1 }));
  assert.ok(findIndex(Incident.schema, { assignedTo: 1, createdAt: -1, _id: -1 }));
});

test('Incident: text search index covers title and description with title weighted higher', () => {
  const [, options] = findIndex(Incident.schema, { title: 'text', description: 'text' });

  assert.ok(options);
  assert.ok(options.weights.title > options.weights.description);
});

test('Incident: ObjectId references target the correct model names', () => {
  for (const path of ['reportedBy', 'assignedTo', 'resolvedBy']) {
    const schemaPath = Incident.schema.path(path);
    assert.equal(schemaPath.options.ref, 'User');
    assert.equal(schemaPath.instance, 'ObjectId');
  }
});

// ---------------------------------------------------------------------------
// IncidentActivity model
// ---------------------------------------------------------------------------

test('IncidentActivity: a valid activity passes validation with defaults', async () => {
  const activity = buildActivity();

  assert.deepEqual(activity.changes, []);
  await assertValid(activity);
});

test('IncidentActivity: incident and actor references are required and valid ObjectIds', async () => {
  await assertInvalidField(buildActivity({ incident: undefined }), 'incident');
  await assertInvalidField(buildActivity({ incident: 'not-an-object-id' }), 'incident');
  await assertInvalidField(buildActivity({ actor: undefined }), 'actor');
  await assertInvalidField(buildActivity({ actor: 'not-an-object-id' }), 'actor');
});

test('IncidentActivity: action is required and restricted to supported values', async () => {
  await assertInvalidField(buildActivity({ action: undefined }), 'action');
  await assertInvalidField(buildActivity({ action: 'deleted' }), 'action');

  for (const action of Object.values(INCIDENT_ACTIVITY_ACTIONS)) {
    await assertValid(buildActivity({ action }));
  }
});

test('IncidentActivity: message is required, trimmed and bounded', async () => {
  await assertInvalidField(buildActivity({ message: undefined }), 'message');
  await assertInvalidField(buildActivity({ message: '   ' }), 'message');
  await assertInvalidField(buildActivity({ message: 'A'.repeat(1001) }), 'message');
  await assertValid(buildActivity({ message: 'A'.repeat(1000) }));

  const activity = buildActivity({ message: '  Incident created.  ' });
  assert.equal(activity.message, 'Incident created.');
});

test('IncidentActivity: valid change history with null values and multiple entries passes', async () => {
  const actorId = newObjectId();
  const activity = buildActivity({
    action: 'priority_changed',
    changes: [
      { field: 'priority', previousValue: 'P3', newValue: 'P1' },
      { field: 'assignedTo', previousValue: null, newValue: actorId.toString() },
      { field: 'resolvedAt', previousValue: null, newValue: null },
    ],
  });

  await assertValid(activity);
  assert.equal(activity.changes.length, 3);
  assert.equal(activity.changes[0].previousValue, 'P3');
  assert.equal(activity.changes[0].newValue, 'P1');
  assert.equal(activity.changes[1].previousValue, null);
  assert.equal(activity.changes[2].newValue, null);
});

test('IncidentActivity: unsupported change fields are rejected', async () => {
  await assertInvalidField(
    buildActivity({ changes: [{ field: 'passwordHash', previousValue: null, newValue: 'x' }] }),
    'changes.0.field'
  );
});

test('IncidentActivity: change values are bounded', async () => {
  await assertValid(
    buildActivity({
      changes: [
        { field: 'description', previousValue: 'A'.repeat(5000), newValue: 'B'.repeat(5000) },
      ],
    })
  );
  await assertInvalidField(
    buildActivity({
      changes: [{ field: 'description', previousValue: 'A'.repeat(5001), newValue: null }],
    }),
    'changes.0.previousValue'
  );
  await assertInvalidField(
    buildActivity({
      changes: [{ field: 'description', previousValue: null, newValue: 'B'.repeat(5001) }],
    }),
    'changes.0.newValue'
  );
});

test('IncidentActivity: change subdocuments do not generate _id fields', async () => {
  const activity = buildActivity({
    changes: [{ field: 'status', previousValue: 'reported', newValue: 'investigating' }],
  });

  await assertValid(activity);
  assert.equal(activity.changes[0]._id, undefined);
  assert.equal(IncidentActivity.schema.path('changes').schema.options._id, false);
  assert.equal(IncidentActivity.schema.path('changes').schema.options.strict, true);
});

test('IncidentActivity: changes array is bounded', async () => {
  const tooManyChanges = Array.from({ length: 51 }, () => ({
    field: 'priority',
    previousValue: 'P3',
    newValue: 'P1',
  }));

  await assertInvalidField(buildActivity({ changes: tooManyChanges }), 'changes');
});

test('IncidentActivity: timeline index, createdAt timestamp and references are configured', () => {
  assert.ok(findIndex(IncidentActivity.schema, { incident: 1, createdAt: -1, _id: -1 }));

  assert.equal(IncidentActivity.schema.options.timestamps.createdAt, true);
  assert.equal(IncidentActivity.schema.options.timestamps.updatedAt, false);
  assert.equal(IncidentActivity.schema.path('updatedAt'), undefined);

  assert.equal(IncidentActivity.schema.path('incident').options.ref, 'Incident');
  assert.equal(IncidentActivity.schema.path('actor').options.ref, 'User');
  assert.equal(IncidentActivity.schema.path('incident').options.immutable, true);
  assert.equal(IncidentActivity.schema.path('actor').options.immutable, true);
});
