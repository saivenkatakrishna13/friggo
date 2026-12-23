import { expect, test } from '@playwright/test';
import { api, createIncident, login, openSignedIn, userId, userName } from '../harness/app.mjs';

/**
 * Role based authorization matrix against the real API.
 * Accounts: admin, engineer A (reporter), engineer B (assignee), engineer C (unrelated).
 */
test.describe('role based permissions', () => {
  let admin;
  let engineerA;
  let engineerB;
  let engineerC;

  test.beforeAll(async () => {
    [admin, engineerA, engineerB, engineerC] = await Promise.all([
      login('admin'),
      login('engineerA'),
      login('engineerB'),
      login('engineerC'),
    ]);
  });

  const patch = (token, id, section, body) =>
    api(`/incidents/${id}/${section}`, { method: 'PATCH', token, body });

  test('administrator can manage any incident', async () => {
    const incident = await createIncident(engineerA.token, { priority: 'P3' });
    const edit = await api(`/incidents/${incident.id}`, {
      method: 'PATCH',
      token: admin.token,
      body: { title: 'Admin edited title', version: incident.version },
    });
    expect(edit.status).toBe(200);

    const priority = await patch(admin.token, incident.id, 'priority', {
      priority: 'P2',
      version: edit.body.data.incident.version,
    });
    expect(priority.status).toBe(200);

    const assign = await patch(admin.token, incident.id, 'assignee', {
      assignedTo: userId('engineerC'),
      version: priority.body.data.incident.version,
    });
    expect(assign.status).toBe(200);

    const status = await patch(admin.token, incident.id, 'status', {
      status: 'investigating',
      version: assign.body.data.incident.version,
    });
    expect(status.status).toBe(200);

    const monitoring = await patch(admin.token, incident.id, 'status', {
      status: 'monitoring',
      version: status.body.data.incident.version,
    });
    expect(monitoring.status).toBe(200);

    const resolved = await api(`/incidents/${incident.id}/resolve`, {
      method: 'POST',
      token: admin.token,
      body: { resolutionNotes: 'Fixed by admin', version: monitoring.body.data.incident.version },
    });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.incident.resolvedBy.id).toBe(userId('admin'));

    const reopened = await api(`/incidents/${incident.id}/reopen`, {
      method: 'POST',
      token: admin.token,
      body: { reason: 'Verification reopen', version: resolved.body.data.incident.version },
    });
    expect(reopened.status).toBe(200);

    const comment = await api(`/incidents/${incident.id}/comments`, {
      method: 'POST',
      token: admin.token,
      body: { message: 'Admin note' },
    });
    expect(comment.status).toBe(201);
  });

  test('reporter can edit, set priority and manage assignment', async () => {
    const incident = await createIncident(engineerA.token, { priority: 'P4' });
    const edit = await api(`/incidents/${incident.id}`, {
      method: 'PATCH',
      token: engineerA.token,
      body: { description: 'Reporter updated the description.', version: incident.version },
    });
    expect(edit.status).toBe(200);

    const priority = await patch(engineerA.token, incident.id, 'priority', {
      priority: 'P2',
      version: edit.body.data.incident.version,
    });
    expect(priority.status).toBe(200);

    const assign = await patch(engineerA.token, incident.id, 'assignee', {
      assignedTo: userId('engineerB'),
      version: priority.body.data.incident.version,
    });
    expect(assign.status).toBe(200);

    const reassign = await patch(engineerA.token, incident.id, 'assignee', {
      assignedTo: userId('engineerC'),
      version: assign.body.data.incident.version,
    });
    expect(reassign.status).toBe(200);

    // The reporter is not the assignee, so status changes stay with B.
    const status = await patch(engineerA.token, incident.id, 'status', {
      status: 'investigating',
      version: reassign.body.data.incident.version,
    });
    expect(status.status).toBe(403);
  });

  test('assignee can edit, change status, resolve and unassign themselves', async () => {
    const incident = await createIncident(engineerA.token, {
      priority: 'P3',
      assignedTo: userId('engineerB'),
    });

    const edit = await api(`/incidents/${incident.id}`, {
      method: 'PATCH',
      token: engineerB.token,
      body: { affectedService: 'Payments queue', version: incident.version },
    });
    expect(edit.status).toBe(200);

    const priority = await patch(engineerB.token, incident.id, 'priority', {
      priority: 'P1',
      version: edit.body.data.incident.version,
    });
    expect(priority.status).toBe(200);

    const investigating = await patch(engineerB.token, incident.id, 'status', {
      status: 'investigating',
      version: priority.body.data.incident.version,
    });
    expect(investigating.status).toBe(200);

    const monitoring = await patch(engineerB.token, incident.id, 'status', {
      status: 'monitoring',
      version: investigating.body.data.incident.version,
    });
    expect(monitoring.status).toBe(200);

    const resolved = await api(`/incidents/${incident.id}/resolve`, {
      method: 'POST',
      token: engineerB.token,
      body: {
        resolutionNotes: 'Drained the queue',
        version: monitoring.body.data.incident.version,
      },
    });
    expect(resolved.status).toBe(200);

    // A resolved incident cannot be edited, but comments stay open.
    const editResolved = await api(`/incidents/${incident.id}`, {
      method: 'PATCH',
      token: engineerB.token,
      body: { title: 'Title change after resolve', version: resolved.body.data.incident.version },
    });
    expect(editResolved.status).toBe(409);

    const comment = await api(`/incidents/${incident.id}/comments`, {
      method: 'POST',
      token: engineerC.token,
      body: { message: 'Comment on a resolved incident' },
    });
    expect(comment.status).toBe(201);

    // Unassign self on an active incident.
    const active = await createIncident(engineerA.token, {
      assignedTo: userId('engineerB'),
    });
    const unassign = await patch(engineerB.token, active.id, 'assignee', {
      assignedTo: null,
      version: active.version,
    });
    expect(unassign.status).toBe(200);
    expect(unassign.body.data.incident.assignedTo).toBeNull();
  });

  test('unrelated engineer can read and comment but cannot change the incident', async () => {
    const incident = await createIncident(engineerA.token, {
      priority: 'P3',
      assignedTo: userId('engineerB'),
    });

    const read = await api(`/incidents/${incident.id}`, { token: engineerC.token });
    expect(read.status).toBe(200);
    const list = await api('/incidents', { token: engineerC.token });
    expect(list.status).toBe(200);

    const edit = await api(`/incidents/${incident.id}`, {
      method: 'PATCH',
      token: engineerC.token,
      body: { title: 'Not allowed', version: incident.version },
    });
    expect(edit.status).toBe(403);

    const priority = await patch(engineerC.token, incident.id, 'priority', {
      priority: 'P1',
      version: incident.version,
    });
    expect(priority.status).toBe(403);

    const assign = await patch(engineerC.token, incident.id, 'assignee', {
      assignedTo: userId('engineerC'),
      version: incident.version,
    });
    expect(assign.status).toBe(403);

    const status = await patch(engineerC.token, incident.id, 'status', {
      status: 'investigating',
      version: incident.version,
    });
    expect(status.status).toBe(403);

    const resolve = await api(`/incidents/${incident.id}/resolve`, {
      method: 'POST',
      token: engineerC.token,
      body: { resolutionNotes: 'Not allowed', version: incident.version },
    });
    expect(resolve.status).toBe(403);

    const comment = await api(`/incidents/${incident.id}/comments`, {
      method: 'POST',
      token: engineerC.token,
      body: { message: 'I can comment on this' },
    });
    expect(comment.status).toBe(201);

    // Nothing changed for the incident itself.
    const fresh = await api(`/incidents/${incident.id}`, { token: engineerC.token });
    expect(fresh.body.data.incident.priority).toBe('P3');
    expect(fresh.body.data.incident.version).toBe(incident.version);
  });

  test('an unrelated engineer can claim an unassigned incident', async () => {
    const incident = await createIncident(engineerA.token);
    const claim = await patch(engineerC.token, incident.id, 'assignee', {
      assignedTo: userId('engineerC'),
      version: incident.version,
    });
    expect(claim.status).toBe(200);
    expect(claim.body.data.incident.assignedTo.id).toBe(userId('engineerC'));
  });

  test('administrators and inactive engineers cannot be assignment targets', async () => {
    const incident = await createIncident(engineerA.token);

    const toAdmin = await patch(engineerA.token, incident.id, 'assignee', {
      assignedTo: userId('admin'),
      version: incident.version,
    });
    expect([400, 409]).toContain(toAdmin.status);
    expect(toAdmin.body.message).toMatch(/active|engineer|assign/i);

    const toInactive = await patch(engineerA.token, incident.id, 'assignee', {
      assignedTo: userId('inactive'),
      version: incident.version,
    });
    expect([400, 409]).toContain(toInactive.status);
  });

  test('the engineer picker hides administrators and inactive accounts', async () => {
    const response = await api('/users/engineers', { token: engineerA.token });
    expect(response.status).toBe(200);
    const names = JSON.stringify(response.body);
    expect(names).not.toContain(userName('admin'));
    expect(names).not.toContain(userName('inactive'));
    expect(names).toContain(userName('engineerA'));
  });

  test('the UI hides actions an unrelated engineer cannot use', async ({ page }) => {
    const incident = await createIncident(engineerA.token, {
      title: 'Permission visibility check',
      assignedTo: userId('engineerB'),
    });

    await openSignedIn(page, engineerC.token, `/incidents/${incident.id}`);
    await expect(page.getByText(/INC-\d+/).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /^Edit details$/ })).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /assign incident|change assignment/i })
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: /start investigation/i })).toHaveCount(0);
    await expect(page.getByRole('radio')).toHaveCount(0);
    await expect(page.getByPlaceholder(/share an update/i)).toBeVisible();
  });

  test('the UI shows assignee actions to the assignee', async ({ page }) => {
    const incident = await createIncident(engineerA.token, {
      title: 'Assignee visibility check',
      assignedTo: userId('engineerB'),
    });

    await openSignedIn(page, engineerB.token, `/incidents/${incident.id}`);
    await expect(page.getByRole('button', { name: /^Edit details$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /start investigation/i })).toBeVisible();
    await expect(page.getByRole('radio').first()).toBeVisible();
  });
});
