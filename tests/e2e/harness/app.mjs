import { expect } from '@playwright/test';
import { readState } from './state.mjs';
import { E2E_PASSWORD, USERS } from '../fixtures/users.mjs';

export const state = readState();
export const TOKEN_KEY = 'incidentflow.token';

export function webUrl(path = '/') {
  return state.webOrigin + path;
}

export function auxUrl(path = '/') {
  return `${state.auxOrigin}${state.apiPrefix}${path}`;
}

export function apiUrl(path = '/') {
  return `${state.apiOrigin}${state.apiPrefix}${path}`;
}

/** Small unique suffix so repeated runs never collide. */
export function unique(prefix = 'e2e') {
  return `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/**
 * Call the real API. `origin` selects the main or the auxiliary process.
 * Returns the HTTP status and the parsed body.
 */
export async function api(
  path,
  { method = 'GET', token, body, origin = 'aux', headers, baseUrl } = {}
) {
  const base = baseUrl ?? (origin === 'aux' ? state.auxOrigin : state.apiOrigin);
  const response = await fetch(`${base}${state.apiPrefix}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

  let parsed = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  return { status: response.status, body: parsed, headers: response.headers };
}

export async function login(key, { origin = 'aux' } = {}) {
  const user = USERS[key];
  const request = (baseUrl) =>
    api('/auth/login', {
      method: 'POST',
      origin,
      baseUrl,
      body: { email: user.email(), password: E2E_PASSWORD },
    });

  let response = await request();

  // The login limiter is per server process. When a long session reaches it,
  // use a fresh process with the same database and signing key.
  if (response.status === 429) {
    const { withFreshApi } = await import('./servers.mjs');
    response = await withFreshApi((baseUrl) => request(baseUrl));
  }

  expect(response.status, `login for ${key}`).toBe(200);
  return { token: response.body.data.accessToken, user: response.body.data.user };
}

/** Set the session token before the app boots, then open a page. */
export async function openSignedIn(page, token, path = '/dashboard') {
  await page.addInitScript(
    ([key, value]) => {
      window.sessionStorage.setItem(key, value);
    },
    [TOKEN_KEY, token]
  );
  await page.goto(webUrl(path), { waitUntil: 'domcontentloaded' });
  await expect(
    page.getByRole('heading', { name: /dashboard|incidents|incident/i }).first()
  ).toBeVisible();
}

export async function go(page, path) {
  await page.goto(webUrl(path), { waitUntil: 'domcontentloaded' });
}

/** Create an incident through the real API and return the incident payload. */
export async function createIncident(token, overrides = {}) {
  const response = await api('/incidents', {
    method: 'POST',
    token,
    body: {
      title: overrides.title ?? 'Test incident ' + unique('title'),
      description: overrides.description ?? 'Test description created by the isolated e2e suite.',
      category: overrides.category ?? 'application',
      affectedService: overrides.affectedService ?? 'Checkout API',
      priority: overrides.priority ?? 'P3',
      assignedTo: overrides.assignedTo ?? null,
    },
  });
  expect(response.status, 'create incident: ' + JSON.stringify(response.body)).toBe(201);
  return response.body.data.incident;
}

export async function getIncident(token, id, { origin = 'aux' } = {}) {
  const response = await api(`/incidents/${id}`, { token, origin });
  return response;
}

export async function listActivities(token, id) {
  const response = await api(`/incidents/${id}/activities?limit=50`, { token });
  expect(response.status).toBe(200);
  return response.body.data.activities;
}

export function userId(key) {
  return state.users[key].id;
}

export function userEmail(key) {
  return state.users[key].email;
}

export function userName(key) {
  return state.users[key].name;
}

export { E2E_PASSWORD, USERS };
