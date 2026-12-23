import { expect, test } from '@playwright/test';
import { api, createIncident, login, openSignedIn, state, userId } from '../harness/app.mjs';
import { seedIncidentSet } from '../harness/dataset.mjs';
import { withDb } from '../harness/mongo.mjs';

const DAY = 24 * 60 * 60 * 1000;

function utcDayStart(date = new Date()) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/** Compute the expected statistics from the isolated database only. */
async function computeExpected(engineerId) {
  return withDb(state.mongoUri, async (connection) => {
    const all = await connection.collection('incidents').find({}).toArray();
    const active = all.filter((row) => row.status !== 'resolved');
    const trendStart = utcDayStart() - 6 * DAY;
    const trendEnd = utcDayStart() + DAY;
    const keys = Array.from({ length: 7 }, (_item, index) =>
      new Date(trendStart + index * DAY).toISOString().slice(0, 10)
    );

    const countBy = (field) =>
      all.reduce((totals, row) => {
        totals[row[field]] = (totals[row[field]] ?? 0) + 1;
        return totals;
      }, {});

    return {
      total: all.length,
      active: active.length,
      resolved: all.filter((row) => row.status === 'resolved').length,
      activeP1: active.filter((row) => row.priority === 'P1').length,
      unassignedActive: active.filter((row) => !row.assignedTo).length,
      activeAssignedToMe: active.filter(
        (row) => row.assignedTo && String(row.assignedTo) === engineerId
      ).length,
      byStatus: countBy('status'),
      byPriority: countBy('priority'),
      byCategory: countBy('category'),
      trend: keys.map((date) => ({
        date,
        created: all.filter(
          (row) =>
            row.createdAt >= new Date(date) && row.createdAt < new Date(+new Date(date) + DAY)
        ).length,
        resolved: all.filter(
          (row) =>
            row.status === 'resolved' &&
            row.resolvedAt &&
            row.resolvedAt >= new Date(date) &&
            row.resolvedAt < new Date(+new Date(date) + DAY)
        ).length,
      })),
      recentIds: [...all]
        .sort((a, b) => b.createdAt - a.createdAt || String(b._id).localeCompare(String(a._id)))
        .slice(0, 5)
        .map((row) => String(row._id)),
    };
  });
}

test.describe('dashboard accuracy', () => {
  let engineerB;

  test.beforeAll(async () => {
    engineerB = await login('engineerB');
    await seedIncidentSet(engineerB.token, 30);
  });

  test('statistics match the database exactly', async () => {
    const expected = await computeExpected(userId('engineerB'));
    const stats = (await api('/dashboard/stats', { token: engineerB.token })).body.data;

    expect(stats.total).toBe(expected.total);
    expect(stats.active).toBe(expected.active);
    expect(stats.resolved).toBe(expected.resolved);
    expect(stats.activeP1).toBe(expected.activeP1);
    expect(stats.unassignedActive).toBe(expected.unassignedActive);
    expect(stats.activeAssignedToMe).toBe(expected.activeAssignedToMe);

    for (const [status, count] of Object.entries(expected.byStatus)) {
      expect(stats.byStatus[status], `byStatus.${status}`).toBe(count);
    }
    for (const [priority, count] of Object.entries(expected.byPriority)) {
      expect(stats.byPriority[priority], `byPriority.${priority}`).toBe(count);
    }
    for (const [category, count] of Object.entries(expected.byCategory)) {
      expect(stats.byCategory[category], `byCategory.${category}`).toBe(count);
    }

    for (const day of expected.trend) {
      const actual = stats.trend.find((row) => row.date === day.date);
      expect(actual, `trend day ${day.date}`).toBeTruthy();
      expect(actual.created).toBe(day.created);
      expect(actual.resolved).toBe(day.resolved);
    }

    expect(stats.recentIncidents.map((row) => row.id)).toEqual(expected.recentIds);
  });

  test('the dashboard cards show the API values', async ({ page }) => {
    const stats = (await api('/dashboard/stats', { token: engineerB.token })).body.data;
    await openSignedIn(page, engineerB.token, '/dashboard');

    const labels = {
      'Total incidents': stats.total,
      Active: stats.active,
      Resolved: stats.resolved,
      'Active P1': stats.activeP1,
      'Unassigned active': stats.unassignedActive,
      'Assigned to me': stats.activeAssignedToMe,
    };

    for (const [label, value] of Object.entries(labels)) {
      const card = page.getByText(label, { exact: true }).first().locator('xpath=../..');
      await expect(card.getByText(String(value), { exact: true })).toBeVisible();
    }

    await expect(page.getByText('Seven-day incident trend')).toBeVisible();
    await expect(page.getByText(/Recent incidents/i)).toBeVisible();
  });

  test('create, priority, assignment, resolve and reopen change the numbers', async () => {
    const before = (await api('/dashboard/stats', { token: engineerB.token })).body.data;

    const incident = await createIncident(engineerB.token, {
      title: 'Dashboard delta incident',
      priority: 'P3',
    });
    let stats = (await api('/dashboard/stats', { token: engineerB.token })).body.data;
    expect(stats.total).toBe(before.total + 1);
    expect(stats.active).toBe(before.active + 1);
    expect(stats.unassignedActive).toBe(before.unassignedActive + 1);
    expect(stats.byStatus.reported).toBe(before.byStatus.reported + 1);

    const p1 = await api(`/incidents/${incident.id}/priority`, {
      method: 'PATCH',
      token: engineerB.token,
      body: { priority: 'P1', version: incident.version },
    });
    expect(p1.status).toBe(200);
    stats = (await api('/dashboard/stats', { token: engineerB.token })).body.data;
    expect(stats.activeP1).toBe(before.activeP1 + 1);
    expect(stats.byPriority.P1).toBe(before.byPriority.P1 + 1);

    const assigned = await api(`/incidents/${incident.id}/assignee`, {
      method: 'PATCH',
      token: engineerB.token,
      body: { assignedTo: userId('engineerB'), version: p1.body.data.incident.version },
    });
    expect(assigned.status).toBe(200);
    stats = (await api('/dashboard/stats', { token: engineerB.token })).body.data;
    expect(stats.unassignedActive).toBe(before.unassignedActive);
    expect(stats.activeAssignedToMe).toBe(before.activeAssignedToMe + 1);

    const investigating = await api(`/incidents/${incident.id}/status`, {
      method: 'PATCH',
      token: engineerB.token,
      body: { status: 'investigating', version: assigned.body.data.incident.version },
    });
    const monitoring = await api(`/incidents/${incident.id}/status`, {
      method: 'PATCH',
      token: engineerB.token,
      body: { status: 'monitoring', version: investigating.body.data.incident.version },
    });
    const resolved = await api(`/incidents/${incident.id}/resolve`, {
      method: 'POST',
      token: engineerB.token,
      body: {
        resolutionNotes: 'Resolved for the dashboard check',
        version: monitoring.body.data.incident.version,
      },
    });
    expect(resolved.status).toBe(200);

    stats = (await api('/dashboard/stats', { token: engineerB.token })).body.data;
    expect(stats.resolved).toBe(before.resolved + 1);
    expect(stats.active).toBe(before.active);
    expect(stats.activeP1).toBe(before.activeP1);
    expect(stats.activeAssignedToMe).toBe(before.activeAssignedToMe);
    const todayKey = new Date(utcDayStart()).toISOString().slice(0, 10);
    const todayBefore = before.trend.find((row) => row.date === todayKey).resolved;
    const todayAfter = stats.trend.find((row) => row.date === todayKey).resolved;
    expect(todayAfter).toBe(todayBefore + 1);

    const reopened = await api(`/incidents/${incident.id}/reopen`, {
      method: 'POST',
      token: engineerB.token,
      body: { reason: 'Dashboard reopen check', version: resolved.body.data.incident.version },
    });
    expect(reopened.status).toBe(200);

    stats = (await api('/dashboard/stats', { token: engineerB.token })).body.data;
    expect(stats.resolved).toBe(before.resolved);
    expect(stats.active).toBe(before.active + 1);
    // Reopened incidents leave the resolved trend count.
    expect(stats.trend.find((row) => row.date === todayKey).resolved).toBe(todayBefore);
    expect(stats.byStatus.investigating).toBe(before.byStatus.investigating + 1);
  });

  test('different engineers see their own assignment count', async () => {
    const forA = (await api('/dashboard/stats', { token: (await login('engineerA')).token })).body
      .data;
    const forB = (await api('/dashboard/stats', { token: engineerB.token })).body.data;
    expect(forA.total).toBe(forB.total);
    expect(forA.activeAssignedToMe).not.toBeUndefined();
    const expectedA = await computeExpected(userId('engineerA'));
    expect(forA.activeAssignedToMe).toBe(expectedA.activeAssignedToMe);
  });
});
