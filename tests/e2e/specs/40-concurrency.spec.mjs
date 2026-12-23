import { expect, test } from '@playwright/test';
import {
  api,
  createIncident,
  getIncident,
  listActivities,
  login,
  userId,
  webUrl,
} from '../harness/app.mjs';

/**
 * Optimistic concurrency: every write sends the version the client has.
 * A stale version must return HTTP 409 and keep the user's draft.
 */
test.describe('optimistic concurrency', () => {
  let engineerA;
  let engineerB;

  test.beforeAll(async () => {
    [engineerA, engineerB] = await Promise.all([login('engineerA'), login('engineerB')]);
  });

  test('the UI keeps the draft, shows the difference and resubmits on confirm', async ({
    browser,
  }) => {
    const incident = await createIncident(engineerA.token, {
      title: 'Concurrent draft base',
      description: 'Original description for the concurrency check.',
      assignedTo: userId('engineerB'),
    });

    const contextA = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const pageA = await contextA.newPage();
    const requests = [];
    pageA.on('request', (request) => {
      if (request.method() === 'PATCH') requests.push(request.url());
    });

    try {
      await pageA.addInitScript(
        ([key, value]) => window.sessionStorage.setItem(key, value),
        ['incidentflow.token', engineerA.token]
      );
      await pageA.goto(webUrl(`/incidents/${incident.id}`), { waitUntil: 'domcontentloaded' });
      await pageA.getByRole('button', { name: 'Edit details' }).click();

      const drawer = pageA.getByRole('dialog', { name: /edit incident/i });
      await expect(drawer).toBeVisible();
      const draftDescription = 'My draft description that must survive the conflict.';
      await drawer.locator('#edit-description').fill(draftDescription);

      // Engineer B saves a priority change first, which bumps the version.
      const priority = await api(`/incidents/${incident.id}/priority`, {
        method: 'PATCH',
        token: engineerB.token,
        body: { priority: 'P1', version: incident.version },
      });
      expect(priority.status).toBe(200);
      expect(priority.body.data.incident.version).toBe(incident.version + 1);

      // Engineer A saves the older draft.
      await drawer.getByRole('button', { name: 'Save changes' }).click();
      const conflict = drawer.getByRole('alert');
      await expect(conflict).toBeVisible();
      await expect(conflict).toContainText(/someone else saved this incident first/i);

      // The draft is still in the form.
      await expect(drawer.locator('#edit-description')).toHaveValue(draftDescription);

      // The failed request is not retried automatically.
      expect(requests.length).toBe(1);

      // Load the latest version and review the difference.
      await drawer.getByRole('button', { name: 'Load latest' }).click();
      await expect(drawer.getByText(/review changes against the latest version/i)).toBeVisible();
      await expect(drawer.getByText(/will be submitted/i)).toBeVisible();

      await drawer.getByRole('button', { name: /confirm and submit/i }).click();
      await expect(drawer).toBeHidden();

      const after = (await getIncident(engineerA.token, incident.id)).body.data.incident;
      expect(after.description).toBe(draftDescription);
      // Engineer B's change is still there.
      expect(after.priority).toBe('P1');

      const activities = await listActivities(engineerA.token, incident.id);
      expect(activities.filter((row) => row.action === 'priority_changed')).toHaveLength(1);
      expect(activities.filter((row) => row.action === 'incident_updated')).toHaveLength(1);
    } finally {
      await contextA.close();
    }
  });

  test('assignment and priority conflicts return 409 without duplicate activity', async () => {
    const incident = await createIncident(engineerA.token, { priority: 'P3' });

    const stale = await api(`/incidents/${incident.id}/assignee`, {
      method: 'PATCH',
      token: engineerA.token,
      body: { assignedTo: userId('engineerC'), version: incident.version },
    });
    expect(stale.status).toBe(200);
    const version = stale.body.data.incident.version;

    const [first, second] = await Promise.all([
      api(`/incidents/${incident.id}/priority`, {
        method: 'PATCH',
        token: engineerA.token,
        body: { priority: 'P2', version },
      }),
      api(`/incidents/${incident.id}/priority`, {
        method: 'PATCH',
        token: engineerA.token,
        body: { priority: 'P4', version },
      }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);

    const activities = await listActivities(engineerA.token, incident.id);
    expect(activities.filter((row) => row.action === 'priority_changed')).toHaveLength(1);
    expect(activities.filter((row) => row.action === 'assigned')).toHaveLength(1);
  });

  test('status, resolve and reopen conflicts are rejected with 409', async () => {
    const incident = await createIncident(engineerA.token, {
      assignedTo: userId('engineerB'),
    });

    const investigating = await api(`/incidents/${incident.id}/status`, {
      method: 'PATCH',
      token: engineerB.token,
      body: { status: 'investigating', version: incident.version },
    });
    expect(investigating.status).toBe(200);

    const staleStatus = await api(`/incidents/${incident.id}/status`, {
      method: 'PATCH',
      token: engineerB.token,
      body: { status: 'monitoring', version: incident.version },
    });
    expect(staleStatus.status).toBe(409);
    expect(staleStatus.body.message).toMatch(/updated by another user/i);

    const monitoring = await api(`/incidents/${incident.id}/status`, {
      method: 'PATCH',
      token: engineerB.token,
      body: { status: 'monitoring', version: investigating.body.data.incident.version },
    });
    expect(monitoring.status).toBe(200);

    const staleResolve = await api(`/incidents/${incident.id}/resolve`, {
      method: 'POST',
      token: engineerB.token,
      body: { resolutionNotes: 'Stale resolve', version: investigating.body.data.incident.version },
    });
    expect(staleResolve.status).toBe(409);

    const resolved = await api(`/incidents/${incident.id}/resolve`, {
      method: 'POST',
      token: engineerB.token,
      body: { resolutionNotes: 'Fresh resolve', version: monitoring.body.data.incident.version },
    });
    expect(resolved.status).toBe(200);

    const staleReopen = await api(`/incidents/${incident.id}/reopen`, {
      method: 'POST',
      token: engineerB.token,
      body: { reason: 'Stale reopen', version: monitoring.body.data.incident.version },
    });
    expect(staleReopen.status).toBe(409);

    const activities = await listActivities(engineerA.token, incident.id);
    expect(activities.filter((row) => row.action === 'resolved')).toHaveLength(1);
    expect(activities.filter((row) => row.action === 'reopened')).toHaveLength(0);
    expect(activities.filter((row) => row.action === 'status_changed')).toHaveLength(2);
  });

  test('the resolve dialog recovers from a conflict in the browser', async ({ browser }) => {
    const incident = await createIncident(engineerA.token, {
      assignedTo: userId('engineerB'),
    });
    const investigating = await api(`/incidents/${incident.id}/status`, {
      method: 'PATCH',
      token: engineerB.token,
      body: { status: 'investigating', version: incident.version },
    });
    const monitoring = await api(`/incidents/${incident.id}/status`, {
      method: 'PATCH',
      token: engineerB.token,
      body: { status: 'monitoring', version: investigating.body.data.incident.version },
    });
    expect(monitoring.status).toBe(200);

    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();

    try {
      await page.addInitScript(
        ([key, value]) => window.sessionStorage.setItem(key, value),
        ['incidentflow.token', engineerB.token]
      );
      await page.goto(webUrl(`/incidents/${incident.id}`), { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Resolve incident' }).click();
      const dialog = page.getByRole('dialog', { name: /resolve incident/i });
      await dialog.getByRole('textbox', { name: /resolution notes/i }).fill('Browser resolution');

      // Another user changes the priority in the meantime.
      await api(`/incidents/${incident.id}/priority`, {
        method: 'PATCH',
        token: engineerA.token,
        body: { priority: 'P2', version: monitoring.body.data.incident.version },
      });

      await dialog.getByRole('button', { name: 'Resolve incident' }).click();
      await expect(dialog.getByRole('alert')).toBeVisible();
      await expect(dialog.getByRole('textbox', { name: /resolution notes/i })).toHaveValue(
        'Browser resolution'
      );

      await dialog.getByRole('button', { name: 'Load latest' }).click();
      await dialog.getByRole('button', { name: /confirm and resolve/i }).click();
      await expect(dialog).toBeHidden();

      const after = (await getIncident(engineerB.token, incident.id)).body.data.incident;
      expect(after.status).toBe('resolved');
      expect(after.resolutionNotes).toBe('Browser resolution');
      expect(after.priority).toBe('P2');
    } finally {
      await context.close();
    }
  });
});
