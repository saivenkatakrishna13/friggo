import { expect, test } from '@playwright/test';
import { api, go, openSignedIn, state, webUrl } from '../harness/app.mjs';
import { USERS, E2E_PASSWORD } from '../fixtures/users.mjs';

test('isolated environment is ready', async ({ page }) => {
  const health = await api('/health', { origin: 'api' });
  expect(health.status).toBe(200);
  expect(health.body.data.database).toBe('connected');

  const response = await page.goto(webUrl('/'), { waitUntil: 'domcontentloaded' });
  expect(response.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const login = await api('/auth/login', {
    method: 'POST',
    origin: 'api',
    body: { email: USERS.engineerA.email(), password: E2E_PASSWORD },
  });
  expect(login.status).toBe(200);
  expect(login.body.data.user.role).toBe('engineer');
  expect(login.body.data.user.passwordHash).toBeUndefined();

  await openSignedIn(page, login.body.data.accessToken);
  await expect(page.getByRole('link', { name: /incidents/i }).first()).toBeVisible();

  await go(page, '/dashboard');
  expect(state.users.admin.id).toMatch(/^[a-f0-9]{24}$/);
});
