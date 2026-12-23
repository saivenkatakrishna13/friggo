import { expect, test } from '@playwright/test';
import {
  api,
  go,
  listActivities,
  login,
  openSignedIn,
  state,
  unique,
  userId,
  userName,
  webUrl,
} from '../harness/app.mjs';

/**
 * Full incident journey with two real browser sessions against the real API
 * and the isolated MongoDB replica set.
 */
async function changeStatus(page, actionLabel) {
  await page.getByRole('button', { name: actionLabel }).click();
  const dialog = page.getByRole('dialog', { name: actionLabel });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm status change' }).click();
  await expect(dialog).toBeHidden();
}

test('complete incident lifecycle across two engineers', async ({ browser }) => {
  const engineerAToken = (await login('engineerA')).token;
  const engineerBToken = (await login('engineerB')).token;

  const contextA = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const contextB = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();

  const title = `Checkout latency spike ${unique('life')}`;
  const description =
    'Card payments take 9 seconds in the EU region. Logs show queue backpressure.';
  let incidentId = '';

  try {
    // 1-3. Engineer A opens the dashboard and creates an incident through the UI.
    await openSignedIn(pageA, engineerAToken, '/dashboard');
    await expect(pageA.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();

    await pageA
      .getByRole('link', { name: /new incident/i })
      .first()
      .click();
    await expect(pageA).toHaveURL(/\/incidents\/new$/);
    await pageA.fill('#incident-title', title);
    await pageA.fill('#incident-description', description);
    await pageA.selectOption('#incident-category', 'application');
    await pageA.fill('#incident-service', 'Payments API');
    await pageA.selectOption('#incident-priority', 'P2');
    await pageA.getByRole('button', { name: 'Create incident' }).click();

    await expect(pageA).toHaveURL(/\/incidents\/[a-f0-9]{24}$/);
    incidentId = pageA.url().split('/').pop();

    // 4-6. Generated number, default status and creation activity.
    const created = await api(`/incidents/${incidentId}`, { token: engineerAToken });
    expect(created.status).toBe(200);
    const incident = created.body.data.incident;
    expect(incident.incidentNumber).toMatch(/^INC-\d{4,}$/);
    expect(incident.status).toBe('reported');
    expect(incident.priority).toBe('P2');
    expect(incident.reportedBy.id).toBe(userId('engineerA'));
    expect(incident.version).toBe(0);

    const initialActivities = await listActivities(engineerAToken, incidentId);
    expect(initialActivities).toHaveLength(1);
    expect(initialActivities[0].action).toBe('incident_created');
    await expect(pageA.getByText('Reported', { exact: true }).first()).toBeVisible();
    await expect(pageA.getByText(/created/i).first()).toBeVisible();

    // 7-8. Edit the description and change the priority.
    await pageA.getByRole('button', { name: 'Edit details' }).click();
    const drawer = pageA.getByRole('dialog', { name: /edit incident/i });
    await expect(drawer).toBeVisible();
    const newDescription = description + ' Queue depth reached 40,000 messages.';
    await drawer.locator('#edit-description').fill(newDescription);
    await drawer.getByRole('button', { name: 'Save changes' }).click();
    await expect(drawer).toBeHidden();

    const afterEdit = await api(`/incidents/${incidentId}`, { token: engineerAToken });
    expect(afterEdit.body.data.incident.description).toBe(newDescription);
    expect(afterEdit.body.data.incident.version).toBe(1);

    await pageA.getByRole('radio', { name: /P1 Critical/ }).click();
    await expect(pageA.getByRole('radio', { name: /P1 Critical/ })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    const afterPriority = await api(`/incidents/${incidentId}`, { token: engineerAToken });
    expect(afterPriority.body.data.incident.priority).toBe('P1');
    expect(afterPriority.body.data.incident.version).toBe(2);

    // 9. Assign the incident to Engineer B.
    await pageA.getByRole('button', { name: /assign incident|change assignment/i }).click();
    const assignDialog = pageA.getByRole('dialog', { name: /change assignment/i });
    await assignDialog.getByRole('combobox').fill('Hana');
    await assignDialog.getByRole('option', { name: new RegExp(userName('engineerB')) }).click();
    await assignDialog.getByRole('button', { name: /assign incident|reassign incident/i }).click();
    await expect(assignDialog).toBeHidden();

    const afterAssign = await api(`/incidents/${incidentId}`, { token: engineerAToken });
    expect(afterAssign.body.data.incident.assignedTo.id).toBe(userId('engineerB'));

    // 10-11. Engineer B signs in and finds the incident.
    await openSignedIn(pageB, engineerBToken, '/incidents?assignedTo=me');
    await expect(pageB.getByText(title).first()).toBeVisible();

    // 12. Start investigation.
    await pageB.getByText(title).first().click();
    await expect(pageB).toHaveURL(new RegExp(`/incidents/${incidentId}$`));
    await changeStatus(pageB, 'Start investigation');
    await expect(pageB.getByText('Investigating', { exact: true }).first()).toBeVisible();

    // 13. Post a comment.
    const comment = 'Added queue metrics dashboard and paged the platform team.';
    await pageB.getByPlaceholder(/share an update/i).fill(comment);
    await pageB.getByRole('button', { name: 'Add comment' }).click();
    await expect(pageB.getByText(comment)).toBeVisible();

    // 14. Move to monitoring.
    await changeStatus(pageB, 'Move to monitoring');
    await expect(pageB.getByText('Monitoring', { exact: true }).first()).toBeVisible();

    // 15-16. Resolve with notes, then check the resolver and timestamp.
    await pageB.getByRole('button', { name: 'Resolve incident' }).click();
    const resolveDialog = pageB.getByRole('dialog', { name: /resolve incident/i });
    const resolutionNotes = 'Increased consumer workers from 8 to 24 and drained the backlog.';
    await resolveDialog.getByRole('textbox', { name: /resolution notes/i }).fill(resolutionNotes);
    await resolveDialog.getByRole('button', { name: 'Resolve incident' }).click();
    await expect(resolveDialog).toBeHidden();
    await expect(pageB.getByText('Resolved', { exact: true }).first()).toBeVisible();

    const resolved = (await api(`/incidents/${incidentId}`, { token: engineerBToken })).body.data
      .incident;
    expect(resolved.status).toBe('resolved');
    expect(resolved.resolutionNotes).toBe(resolutionNotes);
    expect(resolved.resolvedBy.id).toBe(userId('engineerB'));
    expect(Date.parse(resolved.resolvedAt)).toBeGreaterThan(Date.now() - 10 * 60 * 1000);

    // 17-19. Engineer A verifies the resolution and reopens the incident.
    await pageA.reload();
    await expect(pageA.getByText('Resolved', { exact: true }).first()).toBeVisible();
    await expect(pageA.getByText(resolutionNotes).first()).toBeVisible();
    await expect(pageA.getByText(userName('engineerB')).first()).toBeVisible();

    const beforeReopen = await listActivities(engineerAToken, incidentId);
    expect(beforeReopen.map((row) => row.action)).toEqual(
      expect.arrayContaining(['incident_created', 'incident_updated', 'priority_changed'])
    );

    await pageA.getByRole('button', { name: 'Reopen incident' }).click();
    const reopenDialog = pageA.getByRole('dialog', { name: /reopen incident/i });
    await reopenDialog
      .getByRole('textbox', { name: /reason/i })
      .fill('Latency returned after deploy');
    await reopenDialog.getByRole('button', { name: 'Reopen incident' }).click();
    await expect(reopenDialog).toBeHidden();

    // 20-21. Status is investigating again and the old resolution stays in history.
    const reopened = (await api(`/incidents/${incidentId}`, { token: engineerAToken })).body.data
      .incident;
    expect(reopened.status).toBe('investigating');
    expect(reopened.resolutionNotes).toBe('');
    expect(reopened.resolvedAt).toBeNull();

    const reopenedActivities = await listActivities(engineerAToken, incidentId);
    const reopenedEntry = reopenedActivities.find((row) => row.action === 'reopened');
    expect(reopenedEntry).toBeTruthy();
    expect(JSON.stringify(reopenedEntry)).toContain(resolutionNotes);
    expect(
      reopenedActivities.filter((row) => row.action === 'resolved').map((row) => row.changes)
    ).not.toHaveLength(0);

    // 22-23. Engineer B drives the incident to resolution again.
    await pageB.reload();
    await changeStatus(pageB, 'Move to monitoring');
    const monitoring = (await api(`/incidents/${incidentId}`, { token: engineerBToken })).body.data
      .incident;
    expect(monitoring.status, JSON.stringify(monitoring)).toBe('monitoring');

    await pageB.getByRole('button', { name: 'Resolve incident' }).click();
    const secondResolve = pageB.getByRole('dialog', { name: /resolve incident/i });
    await secondResolve
      .getByRole('textbox', { name: /resolution notes/i })
      .fill('Second resolution: added autoscaling on the consumer group.');
    await secondResolve.getByRole('button', { name: 'Resolve incident' }).click();
    await expect(secondResolve).toBeHidden();

    const secondResolved = (await api(`/incidents/${incidentId}`, { token: engineerBToken })).body
      .data.incident;
    expect(secondResolved.status, JSON.stringify(secondResolved)).toBe('resolved');

    // 24. Dashboard totals follow the real data.
    const stats = (await api('/dashboard/stats', { token: engineerBToken })).body.data;
    expect(stats.total).toBeGreaterThan(0);
    expect(stats.resolved).toBeGreaterThan(0);

    await go(pageB, '/dashboard');
    await expect(pageB.getByText('Total incidents').first()).toBeVisible();
    await expect(pageB.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();

    // The final state is persisted: reload reads it back from MongoDB.
    await pageA.reload();
    await expect(pageA.getByText('Resolved', { exact: true }).first()).toBeVisible();
    const persisted = (await api(`/incidents/${incidentId}`, { token: engineerBToken })).body.data
      .incident;
    expect(persisted.status).toBe('resolved');
    expect(persisted.resolutionNotes).toContain('autoscaling');

    const finalActivities = await listActivities(engineerAToken, incidentId);
    expect(finalActivities.length).toBeGreaterThanOrEqual(9);
    expect(finalActivities.filter((row) => row.action === 'resolved')).toHaveLength(2);
  } finally {
    await contextA.close();
    await contextB.close();
  }
});

test('dashboard reflects a newly created incident immediately', async ({ page }) => {
  const token = (await login('engineerC')).token;
  await openSignedIn(page, token, '/dashboard');
  const totalCard = page.getByText('Total incidents').locator('..').locator('..');

  const before = (await api('/dashboard/stats', { token })).body.data.total;
  await expect(totalCard.getByText(String(before), { exact: true })).toBeVisible();

  await api('/incidents', {
    method: 'POST',
    token,
    body: {
      title: `Dashboard refresh ${unique('dash')}`,
      description: 'Created by the dashboard accuracy check.',
      category: 'infrastructure',
      affectedService: 'Queue worker',
      priority: 'P3',
    },
  });

  await page.reload();
  const after = (await api('/dashboard/stats', { token })).body.data.total;
  expect(after).toBe(before + 1);
  await expect(page.getByText(String(after), { exact: true }).first()).toBeVisible();
  expect(state.webOrigin).toBe(page.url().split('/dashboard')[0]);
  expect(webUrl('/dashboard')).toContain('/dashboard');
});
