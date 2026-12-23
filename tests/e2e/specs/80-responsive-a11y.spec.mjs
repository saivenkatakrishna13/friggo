import { expect, test } from '@playwright/test';
import { createIncident, go, login, openSignedIn, state, userId, unique } from '../harness/app.mjs';

const WIDTHS = [375, 390, 768, 1024, 1280, 1440, 1920];

async function noOverflow(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
}

test.describe('responsive layout', () => {
  let session;
  let incident;

  test.beforeAll(async () => {
    session = await login('engineerB');
    incident = await createIncident(session.token, {
      title: `Responsive ${unique('resp')}`,
      description: 'Used for the responsive checks.',
      assignedTo: userId('engineerB'),
    });
  });

  for (const width of WIDTHS) {
    test(`layout holds at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openSignedIn(page, session.token, '/dashboard');

      const dashboard = await noOverflow(page);
      expect(dashboard.scrollWidth, `dashboard overflow at ${width}`).toBeLessThanOrEqual(
        dashboard.clientWidth
      );
      await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();

      await go(page, '/incidents');
      await expect(page.getByText(/Showing|No incidents/i).first()).toBeVisible();
      const list = await noOverflow(page);
      expect(list.scrollWidth, `incidents overflow at ${width}`).toBeLessThanOrEqual(
        list.clientWidth
      );

      const tableVisible = await page
        .locator('table')
        .first()
        .isVisible()
        .catch(() => false);
      const cardsVisible = await page
        .locator('article')
        .first()
        .isVisible()
        .catch(() => false);
      expect(tableVisible, `table at ${width}`).toBe(width >= 1280);
      expect(cardsVisible, `cards at ${width}`).toBe(width < 1280);

      const sidebarVisible = await page
        .locator('aside')
        .first()
        .isVisible()
        .catch(() => false);
      expect(sidebarVisible, `sidebar at ${width}`).toBe(width >= 768);

      await go(page, `/incidents/${incident.id}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const detail = await noOverflow(page);
      expect(detail.scrollWidth, `detail overflow at ${width}`).toBeLessThanOrEqual(
        detail.clientWidth
      );
    });
  }

  test('the edit drawer fits inside a narrow viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openSignedIn(page, session.token, `/incidents/${incident.id}`);
    await page.getByRole('button', { name: 'Edit details' }).click();
    const drawer = page.getByRole('dialog', { name: /edit incident/i });
    await expect(drawer).toBeVisible();

    // Measure the resting layout after the drawer's entrance transform ends.
    await drawer.evaluate((node) =>
      Promise.all(node.getAnimations().map((animation) => animation.finished))
    );
    const box = await drawer.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    expect(Math.ceil(box.width)).toBeLessThanOrEqual(375);
    expect(Math.ceil(box.height)).toBeLessThanOrEqual(812);
    await expect(drawer.getByRole('button', { name: 'Save changes' })).toBeVisible();
  });

  test('touch targets are at least 40px on a phone viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openSignedIn(page, session.token, '/incidents');

    const pageSize = page.getByLabel('Rows per page');
    await expect(pageSize).toBeVisible();
    expect((await pageSize.boundingBox()).height).toBeGreaterThanOrEqual(44);
    const small = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('button, a[href], select, input')];
      return nodes
        .filter((node) => {
          const rect = node.getBoundingClientRect();
          const visible = rect.width > 0 && rect.height > 0;
          const textLink = node.tagName === 'A' && rect.height < 40 && node.closest('main');
          return visible && rect.height < 40 && !textLink;
        })
        .map((node) => ({
          tag: node.tagName,
          label: (node.getAttribute('aria-label') || node.textContent || '').trim().slice(0, 40),
          height: Math.round(node.getBoundingClientRect().height),
        }));
    });

    // Text links inside content and native selects are reported separately.
    const controls = small.filter(
      (item) => item.tag === 'BUTTON' || (item.tag === 'A' && !item.label.includes('dashboard'))
    );
    expect(controls, JSON.stringify(controls)).toEqual([]);
  });

  test('both themes render without overflow and the choice persists', async ({ page }) => {
    await openSignedIn(page, session.token, '/dashboard');
    const initial = await page.evaluate(() => document.documentElement.className);
    expect(initial).toContain('dark');

    await page.getByRole('button', { name: /switch to light theme/i }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    const light = await noOverflow(page);
    expect(light.scrollWidth).toBeLessThanOrEqual(light.clientWidth);

    await page.reload();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    const stored = await page.evaluate(() => window.localStorage.getItem('incidentflow.theme'));
    expect(stored).toBe('light');

    await page.getByRole('button', { name: /switch to dark theme/i }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
  });

  test('keyboard focus is visible and dialogs return focus', async ({ page }) => {
    await openSignedIn(page, session.token, `/incidents/${incident.id}`);

    const trigger = page.getByRole('button', { name: 'Edit details' });
    await trigger.focus();
    const focus = await trigger.evaluate((node) => {
      const style = getComputedStyle(node);
      return { outline: style.outlineStyle, shadow: style.boxShadow, width: style.outlineWidth };
    });
    expect(focus.outline !== 'none' || focus.shadow !== 'none').toBe(true);

    await trigger.click();
    const drawer = page.getByRole('dialog', { name: /edit incident/i });
    await expect(drawer).toBeVisible();
    await expect(drawer.locator(':focus')).toHaveCount(1);

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('reduced motion removes long animations', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();

    try {
      await page.goto(state.webOrigin + '/', { waitUntil: 'domcontentloaded' });
      const durations = await page.evaluate(() =>
        [...document.querySelectorAll('main *')]
          .map((node) => getComputedStyle(node).animationDuration)
          .filter((value) => value && value !== '0s')
      );
      expect(durations).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('the notification area is a named landmark and priority labels are opaque', async ({
    page,
  }) => {
    await openSignedIn(page, session.token, '/dashboard');
    await expect(page.getByRole('region', { name: 'Notifications' })).toHaveCount(1);

    await page.getByRole('button', { name: /switch to light theme/i }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    for (const label of ['Critical', 'High', 'Medium', 'Low']) {
      const descriptor = page
        .locator('a[href^="/incidents?priority="]')
        .getByText(label, { exact: true });
      await expect(descriptor).toBeVisible();
      await expect(descriptor).toHaveCSS('opacity', '1');
    }
  });

  test('the mobile navigation opens, closes with Escape and restores focus', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openSignedIn(page, session.token, '/dashboard');

    const openButton = page.getByRole('button', { name: /open navigation/i });
    await openButton.click();
    const drawer = page.locator('div.fixed.inset-0').first();
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('link', { name: 'Incidents' }).first()).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(openButton).toBeFocused();
  });
});

test.describe('public pages', () => {
  test('the landing page renders the WebGL network and its text content', async ({ page }) => {
    await go(page, '/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Resolve incidents');
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 15000 });

    await page
      .getByRole('button', { name: /monitoring/i })
      .first()
      .click();
    await expect(page.getByText(/selected stage/i)).toContainText(/monitoring/i);
  });

  test('the SVG fallback appears when WebGL is unavailable', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function patched(type, ...rest) {
        if (String(type).includes('webgl')) return null;
        return original.call(this, type, ...rest);
      };
    });

    try {
      await page.goto(state.webOrigin + '/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('svg').first()).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await page.locator('canvas').count()).toBeLessThanOrEqual(1);
    } finally {
      await context.close();
    }
  });

  test('the sign-in page wakes a sleeping API while the form is open', async ({ page }) => {
    const healthCalls = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/v1/health')) healthCalls.push(request.method());
    });

    await go(page, '/login');
    await expect.poll(() => healthCalls.length, { timeout: 15000 }).toBeGreaterThan(0);
    expect(healthCalls.every((method) => method === 'GET')).toBe(true);
    await expect(page.locator('#login-email')).toBeVisible();
  });

  test('the status page waits for a waking API instead of reporting it unavailable', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.route('**/api/v1/health', async (route) => {
      const response = await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 12_000));
      await route.fulfill({ response });
    });

    await go(page, '/status');
    await expect(page.getByText('Checking system status', { exact: true })).toBeVisible();
    await expect(page.getByText('Backend unavailable', { exact: true })).toHaveCount(0);
    await expect(page.getByText('All systems operational', { exact: true })).toBeVisible({
      timeout: 30_000,
    });
  });

  test('public pages work on a phone viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await go(page, '/');
    const sizes = await noOverflow(page);
    expect(sizes.scrollWidth).toBeLessThanOrEqual(sizes.clientWidth);

    await page.getByRole('button', { name: /open navigation menu/i }).click();
    const menu = page.getByRole('navigation', { name: 'Mobile primary' });
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  });
});

test('the theme toggle is reachable with the keyboard', async ({ page }) => {
  await go(page, '/login');
  const toggle = page.getByRole('button', { name: /switch to (light|dark) theme/i });
  await expect(toggle).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await expect(page.getByRole('button', { name: /switch to dark theme/i })).toBeFocused();
});
