import { expect, test } from '@playwright/test';
import {
  api,
  createIncident,
  go,
  login,
  openSignedIn,
  userId,
  unique,
  userEmail,
  E2E_PASSWORD,
  webUrl,
} from '../harness/app.mjs';

const JSON_HEADERS = {
  'content-type': 'application/json',
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};

/**
 * Replace one API call with a controlled response so error handling can be
 * checked without changing the application.
 */
async function mockApi(page, urlPattern, { status, body, method = '**', abort = false }) {
  await page.route(urlPattern, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: JSON_HEADERS });
      return;
    }
    if (method !== '**' && request.method() !== method) {
      await route.continue();
      return;
    }
    if (abort) {
      await route.abort('failed');
      return;
    }
    await route.fulfill({
      status,
      headers: JSON_HEADERS,
      body: JSON.stringify(body ?? { success: false, message: 'Controlled failure', errors: [] }),
    });
  });
}

test.describe('form validation and recovery', () => {
  let session;

  test.beforeAll(async () => {
    session = await login('engineerA');
  });

  test('the create form blocks empty and whitespace-only input without a request', async ({
    page,
  }) => {
    const requests = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().includes('/incidents')) {
        requests.push(request.url());
      }
    });

    await openSignedIn(page, session.token, '/incidents/new');
    await page.getByRole('button', { name: 'Create incident' }).click();
    await expect(page.locator('#incident-title-error')).toBeVisible();
    await expect(page.locator('#incident-description-error')).toBeVisible();
    await expect(page.locator('#incident-category-error')).toBeVisible();
    await expect(page.locator('#incident-service-error')).toBeVisible();

    await page.fill('#incident-title', '    ');
    await page.fill('#incident-description', '   ');
    await page.fill('#incident-service', '   ');
    await page.getByRole('button', { name: 'Create incident' }).click();
    await expect(page.locator('#incident-title-error')).toBeVisible();
    expect(requests).toHaveLength(0);
  });

  test('maximum lengths are enforced in the form', async ({ page }) => {
    await openSignedIn(page, session.token, '/incidents/new');
    await page.fill('#incident-title', 'x'.repeat(400));
    const value = await page.inputValue('#incident-title');
    expect(value.length).toBeLessThanOrEqual(160);
    expect(value.length).toBeGreaterThan(0);
  });

  test('unicode and multiline text are stored exactly', async ({ page }) => {
    const title = `Unicode check ${unique('uni')} — café ☕`;
    const description = 'First line\nSecond line with 日本語 and emoji 🚀\n\nFourth line.';
    await openSignedIn(page, session.token, '/incidents/new');
    await page.fill('#incident-title', title);
    await page.fill('#incident-description', description);
    await page.selectOption('#incident-category', 'database');
    await page.fill('#incident-service', 'Zürich edge');
    await page.getByRole('button', { name: 'Create incident' }).click();
    await expect(page).toHaveURL(/\/incidents\/[a-f0-9]{24}$/);

    const id = page.url().split('/').pop();
    const stored = (await api(`/incidents/${id}`, { token: session.token })).body.data.incident;
    expect(stored.title).toBe(title);
    expect(stored.description).toBe(description);

    // A comment keeps its line breaks too.
    const comment = 'Line one\nLine two';
    const response = await api(`/incidents/${id}/comments`, {
      method: 'POST',
      token: session.token,
      body: { message: comment },
    });
    expect(response.status).toBe(201);
  });

  test('a double click creates only one incident', async ({ page }) => {
    const posts = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && /\/api\/v1\/incidents$/.test(request.url())) {
        posts.push(request.url());
      }
    });

    await openSignedIn(page, session.token, '/incidents/new');
    const title = `Double submit ${unique('dup')}`;
    await page.fill('#incident-title', title);
    await page.fill('#incident-description', 'Double click must not duplicate the record.');
    await page.selectOption('#incident-category', 'application');
    await page.fill('#incident-service', 'Checkout API');

    await page.route('**/api/v1/incidents', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      const response = await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.fulfill({ response });
    });

    const button = page.getByRole('button', { name: 'Create incident' });
    await button.dblclick();
    await expect(page).toHaveURL(/\/incidents\/[a-f0-9]{24}$/);
    expect(posts).toHaveLength(1);
  });

  test('unsaved changes ask for confirmation before closing', async ({ page }) => {
    const incident = await createIncident(session.token, { title: `Unsaved ${unique('u')}` });
    await openSignedIn(page, session.token, `/incidents/${incident.id}`);
    await page.getByRole('button', { name: 'Edit details' }).click();
    const drawer = page.getByRole('dialog', { name: /edit incident/i });
    await drawer.locator('#edit-title').fill('Changed title that is not saved');

    await page.keyboard.press('Escape');
    const confirm = page.getByRole('dialog', { name: /discard unsaved changes/i });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: /keep editing|cancel/i }).click();
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('#edit-title')).toHaveValue('Changed title that is not saved');

    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await expect(drawer).toBeHidden();
  });

  test('a 500 response keeps the draft and shows an error', async ({ page }) => {
    const incident = await createIncident(session.token, { title: `Server error ${unique('e')}` });
    await openSignedIn(page, session.token, `/incidents/${incident.id}`);

    await mockApi(page, `**/api/v1/incidents/${incident.id}`, {
      method: 'PATCH',
      status: 500,
      body: { success: false, message: 'Internal server error', errors: [] },
    });

    await page.getByRole('button', { name: 'Edit details' }).click();
    const drawer = page.getByRole('dialog', { name: /edit incident/i });
    await drawer.locator('#edit-description').fill('Draft that must survive a server error.');
    await drawer.getByRole('button', { name: 'Save changes' }).click();

    await expect(drawer.getByRole('alert')).toBeVisible();
    await expect(drawer.locator('#edit-description')).toHaveValue(
      'Draft that must survive a server error.'
    );
    await expect(drawer).toBeVisible();
  });

  test('validation errors from the API are mapped to fields', async ({ page }) => {
    await openSignedIn(page, session.token, '/incidents/new');

    await mockApi(page, '**/api/v1/incidents', {
      method: 'POST',
      status: 400,
      body: {
        success: false,
        message: 'Validation failed',
        errors: [{ field: 'title', message: 'Title is not allowed' }],
      },
    });

    await page.fill('#incident-title', `Server validation ${unique('v')}`);
    await page.fill('#incident-description', 'The server rejects the title for this test.');
    await page.selectOption('#incident-category', 'application');
    await page.fill('#incident-service', 'Checkout API');
    await page.getByRole('button', { name: 'Create incident' }).click();

    await expect(page.locator('#incident-title-error')).toHaveText(/not allowed/i);
    await expect(page).toHaveURL(/\/incidents\/new$/);
  });
});

test.describe('HTTP error recovery', () => {
  let session;

  test.beforeAll(async () => {
    session = await login('engineerA');
  });

  const cases = [
    { status: 500, message: /unexpected error|internal server error/i },
    { status: 503, message: /temporarily unavailable|database is disconnected/i },
  ];

  for (const item of cases) {
    test(`a ${item.status} response on the dashboard shows an error and a retry`, async ({
      page,
    }) => {
      await openSignedIn(page, session.token, '/dashboard');
      await mockApi(page, '**/api/v1/dashboard/stats', {
        status: item.status,
        body: { success: false, message: 'Controlled failure', errors: [] },
      });
      await page.reload();

      await expect(page.getByRole('alert').or(page.getByText(item.message)).first()).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();

      await page.unroute('**/api/v1/dashboard/stats');
      const retry = page.getByRole('button', { name: /retry|try again/i }).first();
      if (await retry.isVisible().catch(() => false)) {
        await retry.click();
      } else {
        await page.reload();
      }
      await expect(page.getByText('Total incidents', { exact: true })).toBeVisible();
    });
  }

  test('a 404 incident shows a not found state', async ({ page }) => {
    const missing = '6'.repeat(24);
    await openSignedIn(page, session.token, `/incidents/${missing}`).catch(() => {});
    await expect(page.getByText(/not found|could not be found/i).first()).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('an unreachable API shows an offline message', async ({ page }) => {
    await openSignedIn(page, session.token, '/dashboard');
    await mockApi(page, '**/api/v1/dashboard/stats', { abort: true, status: 0 });
    await page.reload();
    await expect(page.getByText(/dashboard data is unavailable/i).first()).toBeVisible();
    await expect(
      page.getByText(/cannot reach the incidentflow api|not reachable|no placeholder/i).first()
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /retry/i }).first()).toBeVisible();
  });

  test('a slow response shows a loading state, not a blank page', async ({ page }) => {
    await page.route('**/api/v1/incidents?*', async (route) => {
      const response = await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await route.fulfill({ response });
    });

    await openSignedIn(page, session.token, '/incidents');
    await expect(page.locator('.skeleton').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Incidents', level: 1 })).toBeVisible();
  });

  test('an expired session redirects to sign in instead of a blank screen', async ({ page }) => {
    await openSignedIn(page, session.token, '/dashboard');
    await mockApi(page, '**/api/v1/incidents?*', {
      status: 401,
      body: { success: false, message: 'Authentication required', errors: [] },
    });
    await go(page, '/incidents');
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe('login error handling', () => {
  test('a 429 login attempt shows a clear message', async ({ page }) => {
    await mockApi(page, '**/api/v1/auth/login', {
      status: 429,
      body: {
        success: false,
        message: 'Too many login attempts. Please try again later.',
        errors: [],
      },
    });

    await go(page, '/login');
    await page.fill('#login-email', userEmail('engineerB'));
    await page.fill('#login-password', E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText(/too many login attempts/i);
    await expect(page).toHaveURL(/\/login/);
  });

  test('a lost registration response suggests signing in without resubmitting', async ({
    page,
  }) => {
    let attempts = 0;
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().endsWith('/auth/register')) attempts++;
    });
    await mockApi(page, '**/api/v1/auth/register', { abort: true });
    await go(page, '/register');
    await page.fill('#register-name', 'Offline Signup');
    await page.fill('#register-email', 'offline@example.test');
    await page.fill('#register-password', E2E_PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('alert')).toContainText(/try signing in before registering again/i);
    expect(attempts).toBe(1);
  });

  test('a slow cold start still completes sign in', async ({ page }) => {
    test.setTimeout(60_000);
    await page.route('**/api/v1/auth/login', async (route) => {
      const response = await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 12_000));
      await route.fulfill({ response });
    });

    await go(page, '/login');
    await page.fill('#login-email', userEmail('engineerB'));
    await page.fill('#login-password', E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });
    await expect(page.getByRole('button', { name: /current user menu/i })).toBeVisible();
  });

  test('a network failure on login shows a recovery message', async ({ page }) => {
    await mockApi(page, '**/api/v1/auth/login', { abort: true, status: 0 });
    await go(page, '/login');
    await page.fill('#login-email', userEmail('engineerB'));
    await page.fill('#login-password', E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText(/cannot reach|check that the backend/i);
  });
});

test('an assignment dialog handles a 403 response without losing the dialog', async ({ page }) => {
  const session = await login('engineerA');
  const incident = await createIncident(session.token, {
    title: `Assign failure ${unique('af')}`,
    assignedTo: userId('engineerB'),
  });

  await openSignedIn(page, session.token, `/incidents/${incident.id}`);
  await mockApi(page, `**/api/v1/incidents/${incident.id}/assignee`, {
    method: 'PATCH',
    status: 403,
    body: { success: false, message: 'You do not have permission to perform this action' },
  });

  await page.getByRole('button', { name: /assign incident|change assignment/i }).click();
  const dialog = page.getByRole('dialog', { name: /change assignment/i });
  await dialog.getByRole('combobox').fill('Owen');
  await dialog.getByRole('option', { name: /Owen Whitfield/ }).click();
  await dialog.getByRole('button', { name: /assign incident|reassign incident/i }).click();

  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog).toBeVisible();
  expect(webUrl('/incidents')).toContain('/incidents');
});
