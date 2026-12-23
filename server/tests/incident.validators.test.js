import test from 'node:test';
import assert from 'node:assert/strict';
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
} from '../src/validators/incident.validators.js';
import { listEngineersQuerySchema } from '../src/validators/user.validators.js';

const VALID_ID = '507f1f77bcf86cd799439011';
const VALID_CREATE = {
  title: 'Payment gateway failure',
  description:
    'Customers cannot complete checkout because the payment service is returning errors.',
  category: 'application',
  affectedService: 'Payment Gateway',
};

function expectIssue(result, field) {
  assert.equal(result.success, false);
  if (field) {
    assert.ok(
      result.error.issues.some((issue) => issue.path.join('.') === field),
      `Expected an issue on "${field}", got: ${result.error.issues.map((issue) => issue.path.join('.')).join(', ')}`
    );
  }
}

test('createIncidentSchema accepts valid input and applies priority and assignee defaults', () => {
  const result = createIncidentSchema.safeParse({
    ...VALID_CREATE,
    title: '  Payment gateway failure  ',
  });

  assert.equal(result.success, true);
  assert.equal(result.data.title, 'Payment gateway failure');
  assert.equal(result.data.priority, 'P3');
  assert.equal(result.data.assignedTo, null);
});

test('createIncidentSchema accepts an engineer assignee and explicit priority', () => {
  const result = createIncidentSchema.safeParse({
    ...VALID_CREATE,
    priority: 'P1',
    assignedTo: VALID_ID,
  });

  assert.equal(result.success, true);
  assert.equal(result.data.priority, 'P1');
  assert.equal(result.data.assignedTo, VALID_ID);
});

test('createIncidentSchema rejects missing required fields', () => {
  const result = createIncidentSchema.safeParse({});

  expectIssue(result, 'title');
  expectIssue(result, 'description');
  expectIssue(result, 'category');
  expectIssue(result, 'affectedService');
});

test('createIncidentSchema rejects invalid title, description, category and affectedService', () => {
  expectIssue(createIncidentSchema.safeParse({ ...VALID_CREATE, title: 'Fix!' }), 'title');
  expectIssue(createIncidentSchema.safeParse({ ...VALID_CREATE, title: 'A'.repeat(151) }), 'title');
  expectIssue(
    createIncidentSchema.safeParse({ ...VALID_CREATE, description: 'Too short' }),
    'description'
  );
  expectIssue(
    createIncidentSchema.safeParse({ ...VALID_CREATE, category: 'frontend' }),
    'category'
  );
  expectIssue(
    createIncidentSchema.safeParse({ ...VALID_CREATE, affectedService: '   ' }),
    'affectedService'
  );
  expectIssue(
    createIncidentSchema.safeParse({ ...VALID_CREATE, affectedService: 'A'.repeat(101) }),
    'affectedService'
  );
});

test('createIncidentSchema rejects invalid priority and invalid assignee', () => {
  expectIssue(createIncidentSchema.safeParse({ ...VALID_CREATE, priority: 'P5' }), 'priority');
  expectIssue(
    createIncidentSchema.safeParse({ ...VALID_CREATE, assignedTo: 'not-an-object-id' }),
    'assignedTo'
  );
});

test('createIncidentSchema rejects all system-controlled and unknown fields', () => {
  for (const field of [
    'incidentNumber',
    'reportedBy',
    'status',
    'version',
    '__v',
    'resolvedAt',
    'resolvedBy',
    'resolutionNotes',
    '$set',
  ]) {
    const result = createIncidentSchema.safeParse({ ...VALID_CREATE, [field]: 'value' });
    assert.equal(result.success, false, `Expected ${field} to be rejected`);
  }
});

test('updateIncidentSchema accepts editable fields with a version', () => {
  const result = updateIncidentSchema.safeParse({
    title: 'Payment gateway outage across checkout',
    affectedService: 'Checkout API',
    version: 0,
  });

  assert.equal(result.success, true);
});

test('updateIncidentSchema requires at least one editable field', () => {
  const result = updateIncidentSchema.safeParse({ version: 0 });
  assert.equal(result.success, false);
});

test('updateIncidentSchema rejects immutable and unexpected fields', () => {
  for (const field of [
    'priority',
    'status',
    'assignedTo',
    'resolutionNotes',
    'resolvedAt',
    'resolvedBy',
    'reportedBy',
    'incidentNumber',
    'version2',
    '$set',
  ]) {
    const result = updateIncidentSchema.safeParse({
      title: 'Payment gateway outage across checkout',
      version: 0,
      [field]: 'value',
    });
    assert.equal(result.success, false, `Expected ${field} to be rejected`);
  }
});

test('updateIncidentSchema validates version and field limits', () => {
  expectIssue(
    updateIncidentSchema.safeParse({ title: 'Payment gateway outage', version: -1 }),
    'version'
  );
  expectIssue(
    updateIncidentSchema.safeParse({ title: 'Payment gateway outage', version: 1.5 }),
    'version'
  );
  expectIssue(
    updateIncidentSchema.safeParse({ title: 'Payment gateway outage', version: '0' }),
    'version'
  );
  expectIssue(updateIncidentSchema.safeParse({ title: 'Payment gateway outage' }), 'version');
  expectIssue(updateIncidentSchema.safeParse({ title: 'Fix!', version: 0 }), 'title');
  expectIssue(updateIncidentSchema.safeParse({ category: 'frontend', version: 0 }), 'category');
});

test('updateAssigneeSchema accepts an ObjectId or null and rejects invalid input', () => {
  assert.equal(updateAssigneeSchema.safeParse({ assignedTo: VALID_ID, version: 0 }).success, true);
  assert.equal(updateAssigneeSchema.safeParse({ assignedTo: null, version: 1 }).success, true);
  expectIssue(updateAssigneeSchema.safeParse({ assignedTo: 'bad', version: 0 }), 'assignedTo');
  expectIssue(updateAssigneeSchema.safeParse({ assignedTo: VALID_ID }), 'version');
  expectIssue(updateAssigneeSchema.safeParse({ version: 0 }), 'assignedTo');
  expectIssue(updateAssigneeSchema.safeParse({ assignedTo: VALID_ID, version: 0, name: 'x' }));
});

test('updatePrioritySchema validates supported priorities and version', () => {
  for (const priority of ['P1', 'P2', 'P3', 'P4']) {
    assert.equal(updatePrioritySchema.safeParse({ priority, version: 1 }).success, true);
  }
  expectIssue(updatePrioritySchema.safeParse({ priority: 'P5', version: 1 }), 'priority');
  expectIssue(updatePrioritySchema.safeParse({ priority: 'P1', version: -1 }), 'version');
  expectIssue(updatePrioritySchema.safeParse({ priority: 'P1', version: 1, extra: true }));
});

test('updateStatusSchema accepts supported statuses and rejects unknown ones', () => {
  for (const status of ['reported', 'investigating', 'monitoring', 'resolved']) {
    assert.equal(updateStatusSchema.safeParse({ status, version: 2 }).success, true);
  }
  expectIssue(updateStatusSchema.safeParse({ status: 'closed', version: 2 }), 'status');
  expectIssue(updateStatusSchema.safeParse({ status: 'monitoring' }), 'version');
});

test('resolveIncidentSchema validates notes and rejects client resolution fields', () => {
  const valid = resolveIncidentSchema.safeParse({
    resolutionNotes: '  Restarted the failed payment service.  ',
    version: 3,
  });

  assert.equal(valid.success, true);
  assert.equal(valid.data.resolutionNotes, 'Restarted the failed payment service.');

  expectIssue(
    resolveIncidentSchema.safeParse({ resolutionNotes: '', version: 3 }),
    'resolutionNotes'
  );
  expectIssue(
    resolveIncidentSchema.safeParse({ resolutionNotes: '   \n  ', version: 3 }),
    'resolutionNotes'
  );
  expectIssue(
    resolveIncidentSchema.safeParse({ resolutionNotes: 'A'.repeat(3001), version: 3 }),
    'resolutionNotes'
  );
  expectIssue(
    resolveIncidentSchema.safeParse({
      resolutionNotes: 'Valid notes.',
      version: 3,
      resolvedAt: '2026-01-01T00:00:00.000Z',
      resolvedBy: VALID_ID,
    })
  );
});

test('reopenIncidentSchema validates reason, version and optional replacement assignee', () => {
  const valid = reopenIncidentSchema.safeParse({
    reason: '  Payment failures have returned.  ',
    version: 4,
  });

  assert.equal(valid.success, true);
  assert.equal(valid.data.reason, 'Payment failures have returned.');

  assert.equal(
    reopenIncidentSchema.safeParse({ reason: 'Still failing.', version: 4, assignedTo: VALID_ID })
      .success,
    true
  );
  assert.equal(
    reopenIncidentSchema.safeParse({ reason: 'Still failing.', version: 4, assignedTo: null })
      .success,
    true
  );
  expectIssue(reopenIncidentSchema.safeParse({ reason: '', version: 4 }), 'reason');
  expectIssue(reopenIncidentSchema.safeParse({ reason: '   ', version: 4 }), 'reason');
  expectIssue(reopenIncidentSchema.safeParse({ reason: 'A'.repeat(501), version: 4 }), 'reason');
  expectIssue(
    reopenIncidentSchema.safeParse({ reason: 'Still failing.', version: 4, assignedTo: 'bad' }),
    'assignedTo'
  );
  expectIssue(
    reopenIncidentSchema.safeParse({
      reason: 'Still failing.',
      version: 4,
      resolvedBy: VALID_ID,
    })
  );
});

test('addCommentSchema trims plain text and rejects empty or excessive comments', () => {
  const valid = addCommentSchema.safeParse({ message: '  The pool is being investigated.  ' });
  assert.equal(valid.success, true);
  assert.equal(valid.data.message, 'The pool is being investigated.');

  const html = '<script>alert(1)</script>';
  assert.equal(addCommentSchema.safeParse({ message: html }).data.message, html);

  expectIssue(addCommentSchema.safeParse({ message: '' }), 'message');
  expectIssue(addCommentSchema.safeParse({ message: '   ' }), 'message');
  expectIssue(addCommentSchema.safeParse({ message: 'A'.repeat(1001) }), 'message');
  expectIssue(addCommentSchema.safeParse({ message: 'ok', actor: VALID_ID }));
});

test('list pagination schemas apply defaults and enforce limits', () => {
  assert.deepEqual(listIncidentsQuerySchema.parse({}), { page: 1, limit: 10 });
  assert.deepEqual(listIncidentsQuerySchema.parse({ page: '2', limit: '25' }), {
    page: 2,
    limit: 25,
  });
  assert.deepEqual(activityQuerySchema.parse({}), { page: 1, limit: 20 });
  assert.deepEqual(activityQuerySchema.parse({ page: '3' }), { page: 3, limit: 20 });

  for (const schema of [listIncidentsQuerySchema, activityQuerySchema]) {
    expectIssue(schema.safeParse({ page: '0' }), 'page');
    expectIssue(schema.safeParse({ page: '-1' }), 'page');
    expectIssue(schema.safeParse({ page: '1.5' }), 'page');
    expectIssue(schema.safeParse({ page: 'abc' }), 'page');
    expectIssue(schema.safeParse({ limit: '0' }), 'limit');
    expectIssue(schema.safeParse({ limit: '101' }), 'limit');
    expectIssue(schema.safeParse({ unsupported: 'value' }));
  }
});

test('incidentIdParamsSchema validates MongoDB ObjectIds', () => {
  assert.equal(incidentIdParamsSchema.safeParse({ id: VALID_ID }).success, true);
  expectIssue(incidentIdParamsSchema.safeParse({ id: 'not-an-id' }), 'id');
  expectIssue(incidentIdParamsSchema.safeParse({ id: '507f1f77bcf86cd79943901' }), 'id');
  expectIssue(incidentIdParamsSchema.safeParse({ id: VALID_ID, extra: 'x' }));
});

test('listEngineersQuerySchema validates optional search input', () => {
  assert.deepEqual(listEngineersQuerySchema.parse({}), {});
  assert.deepEqual(listEngineersQuerySchema.parse({ search: '  Sai  ' }), { search: 'Sai' });
  expectIssue(listEngineersQuerySchema.safeParse({ search: 'A'.repeat(61) }), 'search');
  expectIssue(listEngineersQuerySchema.safeParse({ role: 'admin' }));
});

test('normalizes assignment IDs before comparing ownership or checking for a change', () => {
  assert.equal(
    updateAssigneeSchema.parse({ assignedTo: VALID_ID.toUpperCase(), version: 0 }).assignedTo,
    VALID_ID
  );
});

test('pagination rejects arrays, non-decimal values and unsafe offsets', () => {
  for (const schema of [activityQuerySchema, listIncidentsQuerySchema]) {
    for (const page of [['1'], '1e2', '0x20', String(Number.MAX_SAFE_INTEGER)]) {
      expectIssue(schema.safeParse({ page }), 'page');
    }
    expectIssue(schema.safeParse({ limit: ['5'] }), 'limit');
  }
});

test('rejects embedded nulls before constructing MongoDB search expressions', () => {
  expectIssue(listIncidentsQuerySchema.safeParse({ search: 'cache\0miss' }), 'search');
});
