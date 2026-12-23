import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { api, createIncident, go, login, state, userId } from '../harness/app.mjs';

import { SHOT_DIR } from '../harness/paths.mjs';

const SHOTS = join(SHOT_DIR, 'screenshots');
const TOKEN_KEY = 'incidentflow.token';

async function shot(page, name, options = {}) {
  await page.waitForLoadState('networkidle').catch(() => {});
  // Let entrance transitions finish so the capture shows the final frame.
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, name + '.png'), ...options });
}

async function setTheme(page, theme) {
  await page.addInitScript(
    ([value]) => {
      window.localStorage.setItem('incidentflow.theme', value);
    },
    [theme]
  );
}

async function signedIn(page, token, path) {
  await page.addInitScript(
    ([key, value]) => window.sessionStorage.setItem(key, value),
    [TOKEN_KEY, token]
  );
  await page.goto(state.webOrigin + path, { waitUntil: 'domcontentloaded' });
}

test.describe('screenshot evidence', () => {
  test('capture the required screens with fictional data', async ({ browser }) => {
    test.setTimeout(180_000);
    await mkdir(SHOTS, { recursive: true });

    const engineer = await login('engineerB');
    const reporter = await login('engineerA');

    // Fictional data set for a realistic dashboard.
    const resolved = await createIncident(reporter.token, {
      title: 'Checkout API 502 responses in the EU region',
      description:
        'Card payments fail for EU customers. The edge proxy logs show upstream resets from the checkout pool.',
      category: 'application',
      affectedService: 'Checkout API',
      priority: 'P1',
      assignedTo: userId('engineerB'),
    });
    await createIncident(reporter.token, {
      title: 'Login page blank after identity provider certificate rotation',
      description:
        'Users see a blank screen after sign in. The identity service returns an invalid certificate chain.',
      category: 'security',
      affectedService: 'Identity service',
      priority: 'P2',
      assignedTo: userId('engineerB'),
    });
    await createIncident(engineer.token, {
      title: 'Search results missing for EU tenants',
      description:
        'Search returns no results for tenants in the EU region after the index rebuild.',
      category: 'database',
      affectedService: 'Search cluster',
      priority: 'P3',
    });
    await createIncident(reporter.token, {
      title: 'Kafka consumer lag on order events',
      description: 'Consumer lag reached 40,000 messages. Order confirmation emails are delayed.',
      category: 'infrastructure',
      affectedService: 'Payments worker',
      priority: 'P2',
      assignedTo: userId('engineerB'),
    });

    // Drive the first incident to a resolved state, then reopen it.
    const investigating = await api(`/incidents/${resolved.id}/status`, {
      method: 'PATCH',
      token: engineer.token,
      body: { status: 'investigating', version: resolved.version },
    });
    const monitoring = await api(`/incidents/${resolved.id}/status`, {
      method: 'PATCH',
      token: engineer.token,
      body: { status: 'monitoring', version: investigating.body.data.incident.version },
    });
    const resolvedState = await api(`/incidents/${resolved.id}/resolve`, {
      method: 'POST',
      token: engineer.token,
      body: {
        resolutionNotes:
          'Increased the checkout pool from 40 to 120 workers and drained the backlog.',
        version: monitoring.body.data.incident.version,
      },
    });
    const reopenedState = await api(`/incidents/${resolved.id}/reopen`, {
      method: 'POST',
      token: engineer.token,
      body: {
        reason: 'Latency returned after the evening traffic peak.',
        version: resolvedState.body.data.incident.version,
      },
    });
    await api(`/incidents/${resolved.id}/comments`, {
      method: 'POST',
      token: engineer.token,
      body: { message: 'Added the queue depth dashboard and paged the platform team.' },
    });

    const detailPath = `/incidents/${resolved.id}`;

    // 1-3. Public pages.
    const publicContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const publicPage = await publicContext.newPage();
    await setTheme(publicPage, 'dark');
    await go(publicPage, '/');
    await shot(publicPage, '01-landing-desktop-dark');
    await publicPage.getByRole('button', { name: /switch to light theme/i }).click();
    await shot(publicPage, '02-landing-desktop-light');
    await go(publicPage, '/login');
    await shot(publicPage, '03-login-light');
    await go(publicPage, '/register');
    await shot(publicPage, '04-register-light');

    // Mobile landing.
    await publicPage.setViewportSize({ width: 390, height: 844 });
    await setTheme(publicPage, 'dark');
    await go(publicPage, '/');
    await shot(publicPage, '05-landing-mobile-dark');
    await publicContext.close();

    // 4-10. Authenticated workspace.
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await setTheme(page, 'light');
    await signedIn(page, engineer.token, '/dashboard');
    await shot(page, '06-dashboard-light');

    await setTheme(page, 'dark');
    await signedIn(page, engineer.token, '/dashboard');
    await shot(page, '07-dashboard-dark');

    await signedIn(page, engineer.token, '/incidents');
    await shot(page, '08-incident-list-dark');

    await signedIn(page, engineer.token, '/incidents?status=reported&priority=P2');
    await shot(page, '09-incident-list-filtered-dark');

    await signedIn(page, engineer.token, detailPath);
    await shot(page, '10-incident-detail-dark', { fullPage: true });
    await shot(page, '11-activity-timeline-dark');

    await signedIn(page, engineer.token, '/incidents/new');
    await page.fill('#incident-title', 'Payments queue backlog after deploy');
    await page.fill(
      '#incident-description',
      'Order confirmations are delayed by 12 minutes. The payments worker queue depth is rising.'
    );
    await page.selectOption('#incident-category', 'infrastructure');
    await page.fill('#incident-service', 'Payments worker');
    await page.selectOption('#incident-priority', 'P2');
    await shot(page, '12-incident-create-dark');

    await signedIn(page, engineer.token, detailPath);
    await page.getByRole('button', { name: /assign incident|change assignment/i }).click();
    await expect(page.getByRole('dialog', { name: /change assignment/i })).toBeVisible();
    await shot(page, '13-assignment-dialog-dark');
    await page.keyboard.press('Escape');

    // Resolution dialog on a monitoring incident.
    const monitoringIncident = await createIncident(reporter.token, {
      title: 'CDN cache purge delayed for static assets',
      description: 'Static assets keep the previous version for up to 30 minutes after a deploy.',
      category: 'infrastructure',
      affectedService: 'CDN',
      priority: 'P3',
      assignedTo: userId('engineerB'),
    });
    const step1 = await api(`/incidents/${monitoringIncident.id}/status`, {
      method: 'PATCH',
      token: engineer.token,
      body: { status: 'investigating', version: monitoringIncident.version },
    });
    await api(`/incidents/${monitoringIncident.id}/status`, {
      method: 'PATCH',
      token: engineer.token,
      body: { status: 'monitoring', version: step1.body.data.incident.version },
    });
    await signedIn(page, engineer.token, `/incidents/${monitoringIncident.id}`);
    await page.getByRole('button', { name: 'Resolve incident' }).click();
    await expect(page.getByRole('dialog', { name: /resolve incident/i })).toBeVisible();
    await shot(page, '14-resolution-dialog-dark');
    await page.keyboard.press('Escape');

    // Reopened incident keeps its history.
    await signedIn(page, engineer.token, detailPath);
    await expect(page.getByText('Investigating', { exact: true }).first()).toBeVisible();
    await shot(page, '15-reopened-incident-dark', { fullPage: true });

    // Mobile workspace.
    await page.setViewportSize({ width: 390, height: 844 });
    await signedIn(page, engineer.token, '/dashboard');
    await shot(page, '16-dashboard-mobile-dark');
    await signedIn(page, engineer.token, detailPath);
    await shot(page, '17-incident-detail-mobile-dark');

    await setTheme(page, 'light');
    await page.setViewportSize({ width: 390, height: 844 });
    await signedIn(page, engineer.token, '/dashboard');
    await shot(page, '18-dashboard-mobile-light');

    expect(reopenedState.status).toBe(200);
    await context.close();
  });
});
