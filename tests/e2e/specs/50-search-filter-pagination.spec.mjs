import { expect, test } from '@playwright/test';
import { api, go, login, openSignedIn, userId } from '../harness/app.mjs';
import { seedIncidentSet } from '../harness/dataset.mjs';

/**
 * Search, filtering and pagination against the real API and a seeded data set.
 * The data set is created through the API in the isolated database.
 */
test.describe('search, filters and pagination', () => {
  let engineerA;
  let dataset;

  test.beforeAll(async () => {
    engineerA = await login('engineerA');
    dataset = await seedIncidentSet(engineerA.token, 30);
  });

  const list = async (query) => {
    const response = await api(`/incidents?${query}`, { token: engineerA.token });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    return response.body.data;
  };

  test('search matches number, title, description and service, case-insensitively', async () => {
    const target = dataset.incidents[2];

    const byNumber = await list(`search=${encodeURIComponent(target.incidentNumber)}`);
    expect(byNumber.incidents.map((row) => row.id)).toContain(target.id);

    const byTitle = await list(`search=${encodeURIComponent('payment gateway latency')}`);
    expect(byTitle.pagination.totalItems).toBeGreaterThanOrEqual(3);

    const byUpper = await list(`search=${encodeURIComponent('PAYMENT GATEWAY LATENCY')}`);
    expect(byUpper.pagination.totalItems).toBe(byTitle.pagination.totalItems);

    const byDescription = await list(
      `search=${encodeURIComponent('literal punctuation search target')}`
    );
    expect(byDescription.pagination.totalItems).toBe(1);
    expect(byDescription.incidents[0].title).toContain('Cache [v1].* failure');

    const byService = await list(`search=${encodeURIComponent('identity service')}`);
    expect(byService.pagination.totalItems).toBeGreaterThan(0);
    for (const row of byService.incidents) {
      expect(row.affectedService).toBe('Identity service');
    }
  });

  test('literal punctuation is escaped in the search', async () => {
    const result = await list(`search=${encodeURIComponent('[V1].*')}`);
    expect(result.pagination.totalItems).toBe(1);
    expect(result.incidents[0].title).toContain('Cache [v1].* failure');
  });

  test('status, priority, category and ownership filters match the data', async () => {
    const reported = await list('status=reported&limit=100');
    expect(reported.pagination.totalItems).toBeGreaterThan(0);
    for (const row of reported.incidents) expect(row.status).toBe('reported');

    const p1 = await list('priority=P1&limit=100');
    for (const row of p1.incidents) expect(row.priority).toBe('P1');

    const database = await list('category=database&limit=100');
    for (const row of database.incidents) expect(row.category).toBe('database');

    const assignedToMe = await list('assignedTo=me&limit=100');
    for (const row of assignedToMe.incidents) {
      expect(row.assignedTo?.id).toBe(userId('engineerA'));
    }

    const reportedByMe = await list('reportedBy=me&limit=100');
    expect(reportedByMe.pagination.totalItems).toBeGreaterThan(0);
    for (const row of reportedByMe.incidents) {
      expect(row.reportedBy.id).toBe(userId('engineerA'));
    }

    const unassigned = await list('assignedTo=unassigned&limit=100');
    for (const row of unassigned.incidents) {
      expect(row.assignedTo).toBeNull();
    }

    const combined = await list('status=reported&priority=P1&limit=100');
    for (const row of combined.incidents) {
      expect(row.status).toBe('reported');
      expect(row.priority).toBe('P1');
    }
  });

  test('date ranges use UTC calendar days and are inclusive', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const todayList = await list(`from=${today}&to=${today}&limit=100`);
    expect(todayList.pagination.totalItems).toBeGreaterThan(0);

    const futureList = await list('from=2099-01-01&to=2099-01-02');
    expect(futureList.pagination.totalItems).toBe(0);
    expect(futureList.incidents).toHaveLength(0);

    const invalidRange = await api('/incidents?from=2026-02-02&to=2026-02-01', {
      token: engineerA.token,
    });
    expect(invalidRange.status).toBe(400);
  });

  test('sorting is deterministic in both directions', async () => {
    const asc = await list('sortBy=priority&order=asc&limit=100');
    const desc = await list('sortBy=priority&order=desc&limit=100');
    const rank = { P1: 1, P2: 2, P3: 3, P4: 4 };

    const ascRanks = asc.incidents.map((row) => rank[row.priority]);
    expect([...ascRanks].sort((a, b) => a - b)).toEqual(ascRanks);
    const descRanks = desc.incidents.map((row) => rank[row.priority]);
    expect([...descRanks].sort((a, b) => b - a)).toEqual(descRanks);

    const newest = await list('sortBy=createdAt&order=desc&limit=5');
    const dates = newest.incidents.map((row) => Date.parse(row.createdAt));
    expect([...dates].sort((a, b) => b - a)).toEqual(dates);
  });

  test('pagination totals, last page and out-of-range pages', async () => {
    const first = await list('limit=10&page=1');
    expect(first.incidents).toHaveLength(10);
    expect(first.pagination.totalItems).toBeGreaterThanOrEqual(30);
    expect(first.pagination.totalPages).toBe(
      Math.ceil(first.pagination.totalItems / first.pagination.limit)
    );

    const lastPage = first.pagination.totalPages;
    const last = await list(`limit=10&page=${lastPage}`);
    expect(last.incidents.length).toBe(
      first.pagination.totalItems - (lastPage - 1) * first.pagination.limit
    );

    const beyond = await list(`limit=10&page=${lastPage + 5}`);
    expect(beyond.incidents).toHaveLength(0);
    expect(beyond.pagination.totalItems).toBe(first.pagination.totalItems);
  });

  test('cursor pagination returns every record once', async () => {
    const filters = 'sortBy=priority&order=asc&limit=4';
    const expected = await list('sortBy=priority&order=asc&limit=100');
    const seen = [];
    let cursor = 'start';

    for (let page = 0; page < 40; page += 1) {
      const data = await list(`${filters}&cursor=${encodeURIComponent(cursor)}`);
      seen.push(...data.incidents.map((row) => row.id));
      if (!data.pagination.nextCursor) break;
      cursor = data.pagination.nextCursor;
    }

    expect(seen).toHaveLength(expected.incidents.length);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toEqual(expected.incidents.map((row) => row.id));
  });

  test('the browser keeps filters in the URL and in the list', async ({ page }) => {
    await openSignedIn(page, engineerA.token, '/incidents');
    await expect(page.getByRole('heading', { name: 'Incidents', level: 1 })).toBeVisible();

    await page.selectOption('#incident-filter-status', 'reported');
    await expect(page).toHaveURL(/status=reported/);

    const filtered = await list('status=reported&limit=10');
    await expect(page.getByText(/Showing 1–\d+ of/)).toBeVisible();

    const firstRowNumber = filtered.incidents[0].incidentNumber;
    await expect(page.getByText(firstRowNumber).first()).toBeVisible();

    await page.reload();
    await expect(page).toHaveURL(/status=reported/);
    await expect(page.getByText(firstRowNumber).first()).toBeVisible();

    await go(page, '/dashboard');
    await page.goBack();
    await expect(page).toHaveURL(/status=reported/);
    await expect(page.getByText(firstRowNumber).first()).toBeVisible();

    await page.goForward();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('filters survive opening an incident and coming back', async ({ page }) => {
    await openSignedIn(page, engineerA.token, '/incidents?status=reported&priority=P1');
    const data = await list('status=reported&priority=P1&limit=1');

    expect(data.incidents).toHaveLength(1);
    const target = data.incidents[0];
    await page.getByText(target.incidentNumber).first().click();
    await expect(page).toHaveURL(new RegExp(`/incidents/${target.id}$`));

    await page.goBack();
    await expect(page).toHaveURL(/status=reported/);
    await expect(page).toHaveURL(/priority=P1/);
  });

  test('clear filters returns the unfiltered list', async ({ page }) => {
    await openSignedIn(page, engineerA.token, '/incidents?status=reported&search=payment');
    await page.getByRole('button', { name: /clear filters/i }).click();
    await expect(page).toHaveURL(/\/incidents$/);
    await expect(page.getByText(/Showing 1–\d+ of/)).toBeVisible();
  });
});
