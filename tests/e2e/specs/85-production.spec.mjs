import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { createIncident, login, state, userId, unique } from '../harness/app.mjs';
import { APP_DIR } from '../harness/paths.mjs';

const BASE = state.webOrigin;

async function openWithToken(page, token, path) {
  await page.addInitScript(
    ([key, value]) => window.sessionStorage.setItem(key, value),
    ['incidentflow.token', token]
  );
  const response = await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
  return response;
}

test.describe('production build', () => {
  let session;
  let incident;

  test.beforeAll(async () => {
    session = await login('engineerB');
    incident = await createIncident(session.token, {
      title: `Production route ${unique('prod')}`,
      description: 'Created for the production build checks.',
      assignedTo: userId('engineerB'),
    });
  });

  test('the entry document, assets and favicon load', async ({ page }) => {
    const failures = [];
    page.on('response', (response) => {
      const url = response.url();
      if (url.startsWith(state.apiOrigin)) return;
      if (response.status() >= 400) failures.push(`${response.status()} ${url}`);
    });

    const response = await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    expect(response.status()).toBe(200);
    expect(failures).toEqual([]);

    const html = await response.text();
    expect(html).toContain('<div id="root">');
    expect(html).toContain('type="module"');

    const iconHref = await page.getAttribute('link[rel="icon"]', 'href').catch(() => null);
    if (iconHref) {
      const iconResponse = await page.request.get(new URL(iconHref, BASE).toString());
      expect(iconResponse.status()).toBe(200);
    }

    const scripts = await page.locator('script[src]').count();
    expect(scripts).toBeGreaterThanOrEqual(1);
  });

  test('deep links and refresh work on protected routes', async ({ page }) => {
    for (const path of ['/dashboard', '/incidents', `/incidents/${incident.id}`]) {
      const response = await openWithToken(page, session.token, path);
      expect(response.status(), `status for ${path}`).toBe(200);
      await expect(page.getByRole('button', { name: /current user menu/i })).toBeVisible();
      expect(page.url()).toContain(path);

      await page.reload();
      await expect(page.getByRole('button', { name: /current user menu/i })).toBeVisible();
      expect(page.url()).toContain(path);
    }
  });

  test('lazy loaded pages arrive as separate chunks', async ({ page }) => {
    const requests = [];
    page.on('requestfinished', (request) => {
      if (request.url().endsWith('.js')) requests.push(request.url());
    });

    await openWithToken(page, session.token, '/dashboard');
    await page
      .getByRole('link', { name: /^Incidents$/ })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: 'Incidents', level: 1 })).toBeVisible();

    const names = requests.map((url) => url.split('/').pop());
    expect(names.some((name) => /^DashboardPage-/.test(name))).toBe(true);
    expect(names.some((name) => /^IncidentsPage-/.test(name))).toBe(true);
  });

  test('the client calls the configured API origin only', async ({ page }) => {
    const apiHosts = new Set();
    page.on('request', (request) => {
      if (request.url().includes('/api/v1/')) apiHosts.add(new URL(request.url()).origin);
    });

    await openWithToken(page, session.token, '/dashboard');
    await page.reload();
    await expect(page.getByText('Total incidents', { exact: true })).toBeVisible();

    expect([...apiHosts]).toEqual([state.apiOrigin]);
  });

  test('no console errors or failed requests on main pages', async ({ page }) => {
    const errors = [];
    const failed = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push('pageerror: ' + error.message));
    page.on('response', (response) => {
      if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
    });

    await openWithToken(page, session.token, '/dashboard');
    await expect(page.getByText('Total incidents', { exact: true })).toBeVisible();
    await page.goto(BASE + '/incidents', { waitUntil: 'networkidle' });
    await page.goto(BASE + `/incidents/${incident.id}`, { waitUntil: 'networkidle' });
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.goto(BASE + '/login', { waitUntil: 'networkidle' });

    expect(failuresFrom(errors), JSON.stringify(errors)).toEqual([]);
    expect(failed, JSON.stringify(failed)).toEqual([]);
  });

  test('the production entry and lazy 3D scene stay within their size budgets', async () => {
    const assets = join(APP_DIR, 'client', 'dist', 'assets');
    const files = readdirSync(assets);
    for (const [prefix, maxBytes] of [
      ['index-', 500000],
      ['ServiceNetworkCanvas-', 600000],
    ]) {
      const file = files.find((name) => name.startsWith(prefix) && name.endsWith('.js'));
      expect(file, prefix).toBeDefined();
      expect(statSync(join(assets, file)).size, file).toBeLessThanOrEqual(maxBytes);
    }
  });
});

function failuresFrom(errors) {
  // ResizeObserver and download errors are not application failures.
  return errors.filter((text) => !/favicon|Download the React DevTools/i.test(text));
}
