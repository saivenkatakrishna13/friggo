import { expect, test } from '@playwright/test';
import { api, login, openSignedIn, state } from '../harness/app.mjs';
import { withDb } from '../harness/mongo.mjs';

/**
 * Empty state check. This file runs last because it removes every incident from
 * the isolated test database. Users are kept so the session still works.
 */
test('an empty database shows zeros, seven zero trend days and an empty state', async ({
  page,
}) => {
  const session = await login('engineerB');

  await withDb(state.mongoUri, async (connection) => {
    await connection.collection('incidents').deleteMany({});
    await connection.collection('incidentactivities').deleteMany({});
    await connection.collection('counters').deleteMany({});
  });

  const stats = (await api('/dashboard/stats', { token: session.token })).body.data;
  expect(stats.total).toBe(0);
  expect(stats.active).toBe(0);
  expect(stats.resolved).toBe(0);
  expect(stats.activeP1).toBe(0);
  expect(stats.unassignedActive).toBe(0);
  expect(stats.activeAssignedToMe).toBe(0);
  expect(stats.recentIncidents).toEqual([]);
  expect(stats.trend).toHaveLength(7);
  expect(stats.trend.every((day) => day.created === 0 && day.resolved === 0)).toBe(true);
  expect(Object.values(stats.byStatus).every((value) => value === 0)).toBe(true);
  expect(Object.values(stats.byPriority).every((value) => value === 0)).toBe(true);
  expect(Object.values(stats.byCategory).every((value) => value === 0)).toBe(true);

  await openSignedIn(page, session.token, '/dashboard');
  await expect(page.getByText('Total incidents', { exact: true })).toBeVisible();
  const card = page.getByText('Total incidents', { exact: true }).locator('xpath=../..');
  await expect(card.getByText('0', { exact: true })).toBeVisible();

  await page.goto(`${state.webOrigin}/incidents`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText(/no incidents/i).first()).toBeVisible();
});
