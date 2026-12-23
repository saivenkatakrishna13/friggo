import { expect, test } from '@playwright/test';
import {
  E2E_PASSWORD,
  TOKEN_KEY,
  USERS,
  api,
  createIncident,
  go,
  login,
  openSignedIn,
  state,
  unique,
  userEmail,
  webUrl,
} from '../harness/app.mjs';
import { withFreshApi } from '../harness/servers.mjs';

const PASSWORD = E2E_PASSWORD;

async function uiSignIn(page, key) {
  await go(page, '/login');
  await page.fill('#login-email', userEmail(key));
  await page.fill('#login-password', PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test.describe('registration and login API rules', () => {
  // Each of these tests gets a new API process so the per-process rate limit
  // counters start clean and repeated verification stays deterministic.
  const withApi = (fn) => withFreshApi((baseUrl) => fn(baseUrl));

  test('valid registration returns a safe user and a token', async () => {
    await withApi(async (baseUrl) => {
      const email = `${unique('new.engineer')}@example.test`;
      const response = await api('/auth/register', {
        method: 'POST',
        baseUrl,
        body: { name: 'Quiet Badger', email, password: PASSWORD },
      });

      expect(response.status).toBe(201);
      expect(response.body.data.user.email).toBe(email);
      expect(response.body.data.user.role).toBe('engineer');
      expect(response.body.data.user.createdAt).toBeTruthy();
      expect(response.body.data.accessToken).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
      const raw = JSON.stringify(response.body);
      expect(raw).not.toContain('passwordHash');
      expect(raw).not.toContain('$2a$');
      expect(raw).not.toContain('$2b$');
    });
  });

  test('duplicate email returns 409 after normalization', async () => {
    await withApi(async (baseUrl) => {
      const email = `${unique('duplicate')}@example.test`;
      const first = await api('/auth/register', {
        method: 'POST',
        baseUrl,
        body: { name: 'First Owner', email, password: PASSWORD },
      });
      expect(first.status).toBe(201);

      const second = await api('/auth/register', {
        method: 'POST',
        baseUrl,
        body: { name: 'Second Owner', email: `  ${email.toUpperCase()} `, password: PASSWORD },
      });

      expect(second.status).toBe(409);
      expect(second.body.success).toBe(false);
    });
  });

  test('email is trimmed, lowercased and usable for login', async () => {
    await withApi(async (baseUrl) => {
      const base = unique('normalize');
      const response = await api('/auth/register', {
        method: 'POST',
        baseUrl,
        body: { name: 'Case Tester', email: `  ${base}@Example.Test `, password: PASSWORD },
      });
      expect(response.status).toBe(201);
      expect(response.body.data.user.email).toBe(`${base}@example.test`);

      const loginResponse = await api('/auth/login', {
        method: 'POST',
        baseUrl,
        body: { email: `${base}@EXAMPLE.test`, password: PASSWORD },
      });
      expect(loginResponse.status).toBe(200);
      expect(loginResponse.body.data.user.email).toBe(`${base}@example.test`);
    });
  });

  test('invalid emails and weak passwords are rejected with field errors', async () => {
    await withApi(async (baseUrl) => {
      const invalidEmail = await api('/auth/register', {
        method: 'POST',
        baseUrl,
        body: { name: 'Bad Email', email: 'not-an-email', password: PASSWORD },
      });
      expect(invalidEmail.status).toBe(400);
      expect(JSON.stringify(invalidEmail.body.errors)).toMatch(/valid email/i);

      const shortPassword = await api('/auth/register', {
        method: 'POST',
        baseUrl,
        body: {
          name: 'Short Password',
          email: `${unique('short')}@example.test`,
          password: 'abc1234',
        },
      });
      expect(shortPassword.status).toBe(400);
      expect(JSON.stringify(shortPassword.body.errors)).toMatch(/at least 8/i);

      const missingFields = await api('/auth/register', { method: 'POST', baseUrl, body: {} });
      expect(missingFields.status).toBe(400);
      expect(missingFields.body.success).toBe(false);

      const tooLong = await api('/auth/register', {
        method: 'POST',
        baseUrl,
        body: {
          name: 'Long Password',
          email: `${unique('long')}@example.test`,
          password: 'a'.repeat(73),
        },
      });
      expect(tooLong.status).toBe(400);
      expect(JSON.stringify(tooLong.body.errors)).toMatch(/72 bytes/i);
    });
  });

  test('the 72 byte limit counts UTF-8 bytes, and spaces are preserved', async () => {
    await withApi(async (baseUrl) => {
      // 36 multi-byte characters are exactly 72 bytes.
      const exactly72 = 'é'.repeat(36);
      const accepted = await api('/auth/register', {
        method: 'POST',
        baseUrl,
        body: {
          name: 'Byte Counter',
          email: `${unique('bytes')}@example.test`,
          password: exactly72,
        },
      });
      expect(accepted.status).toBe(201);

      const rejected = await api('/auth/register', {
        method: 'POST',
        baseUrl,
        body: {
          name: 'Byte Counter Two',
          email: `${unique('bytes2')}@example.test`,
          password: 'é'.repeat(37),
        },
      });
      expect(rejected.status).toBe(400);

      const spaced = '  spaced pass  ';
      const email = `${unique('spaces')}@example.test`;
      const created = await api('/auth/register', {
        method: 'POST',
        baseUrl,
        body: { name: 'Space Keeper', email, password: spaced },
      });
      expect(created.status).toBe(201);

      const trimmedAttempt = await api('/auth/login', {
        method: 'POST',
        baseUrl,
        body: { email, password: 'spaced pass' },
      });
      expect(trimmedAttempt.status).toBe(401);

      const exactAttempt = await api('/auth/login', {
        method: 'POST',
        baseUrl,
        body: { email, password: spaced },
      });
      expect(exactAttempt.status).toBe(200);
    });
  });

  test('wrong password returns 401 without leaking account details', async () => {
    const response = await api('/auth/login', {
      method: 'POST',
      body: { email: userEmail('engineerA'), password: 'wrong-password-value' },
    });
    expect(response.status).toBe(401);
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|bcrypt/i);
  });

  test('an inactive account cannot sign in', async () => {
    const response = await api('/auth/login', {
      method: 'POST',
      body: { email: userEmail('inactive'), password: PASSWORD },
    });
    expect([401, 403]).toContain(response.status);
    expect(response.body.data).toBeUndefined();
    expect(response.body.message).toMatch(/invalid email or password/i);
  });

  test('profile responses never expose password hashes', async () => {
    const session = await login('admin');
    const me = await api('/auth/me', { token: session.token });
    expect(me.status).toBe(200);
    expect(me.body.data.user).not.toHaveProperty('passwordHash');

    const engineers = await api('/users/engineers', { token: session.token });
    expect(engineers.status).toBe(200);
    expect(JSON.stringify(engineers.body)).not.toContain('passwordHash');
  });
});

test.describe('browser session behaviour', () => {
  test('registration through the form creates an account and signs in', async ({ page }) => {
    const email = `${unique('ui.register')}@example.test`;
    await go(page, '/register');
    await page.fill('#register-name', 'Browser Signup');
    await page.fill('#register-email', email);
    await page.fill('#register-password', PASSWORD);
    await expect(page.getByText(/bytes$/)).toBeVisible();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('button', { name: /current user menu/i })).toBeVisible();
    await expect(page.getByText('Browser Signup')).toBeVisible();
  });

  test('invalid form input is blocked before any request', async ({ page }) => {
    await go(page, '/register');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.locator('#register-name-error')).toBeVisible();
    await expect(page.locator('#register-email-error')).toBeVisible();
    await expect(page.locator('#register-password-error')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('wrong password shows an inline error and stays on the page', async ({ page }) => {
    await go(page, '/login');
    await page.fill('#login-email', userEmail('engineerB'));
    await page.fill('#login-password', 'definitely-not-it');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('a signed in session survives a page refresh', async ({ page }) => {
    await uiSignIn(page, 'engineerA');
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('button', { name: /current user menu/i })).toBeVisible();

    const stored = await page.evaluate(
      ([key]) => ({
        session: window.sessionStorage.getItem(key),
        local: JSON.stringify(window.localStorage),
      }),
      [TOKEN_KEY]
    );
    expect(stored.session).toBeTruthy();
    expect(stored.local).not.toContain('eyJ');
  });

  test('protected routes redirect to sign in and keep a safe return path', async ({ page }) => {
    await go(page, '/incidents');
    await expect(page).toHaveURL(/\/login\?returnTo=%2Fincidents/);
    await page.fill('#login-email', userEmail('engineerC'));
    await page.fill('#login-password', PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/incidents$/);
  });

  test('an external return path is replaced by the dashboard', async ({ page }) => {
    await go(page, '/login?returnTo=https%3A%2F%2Fevil.example.com%2Fsteal');
    await page.fill('#login-email', userEmail('engineerC'));
    await page.fill('#login-password', PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(new RegExp(`${state.webOrigin}/dashboard$`));
  });

  test('logout clears the session and private data', async ({ page }) => {
    const session = await login('engineerA');
    await createIncident(session.token, { title: `Logout privacy ${unique('note')}` });

    // Sign in through the form so no injected token survives the later reload.
    await uiSignIn(page, 'engineerA');
    await page
      .getByRole('link', { name: /^Incidents$/ })
      .first()
      .click();
    await expect(page.getByText(/INC-\d+/).first()).toBeVisible();

    await page.getByRole('button', { name: /current user menu/i }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);

    const storedToken = await page.evaluate(
      ([key]) => window.sessionStorage.getItem(key),
      [TOKEN_KEY]
    );
    expect(storedToken).toBeNull();

    await go(page, '/incidents');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText(/INC-\d+/)).toHaveCount(0);
  });

  test('a tampered token is rejected and the user is sent to sign in', async ({ page }) => {
    const session = await login('engineerA');
    const parts = session.token.split('.');
    const tampered = `${parts[0]}.${Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(parts[1], 'base64url').toString()), sub: 'x' })
    ).toString('base64url')}.${parts[2]}`;

    await openSignedIn(page, tampered, '/incidents').catch(() => {});
    await expect(page).toHaveURL(/\/login/);
  });

  test('switching users does not show the previous account', async ({ page }) => {
    await uiSignIn(page, 'engineerA');
    await expect(page.getByText(USERS.engineerA.name)).toBeVisible();

    await page.getByRole('button', { name: /current user menu/i }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await uiSignIn(page, 'admin');

    await expect(page.getByText(USERS.admin.name)).toBeVisible();
    await expect(page.getByText(USERS.engineerA.name)).toHaveCount(0);
    const url = new URL(page.url());
    expect(url.search).toBe('');
  });

  test('authenticated requests never put the token in the URL', async ({ page }) => {
    const session = await login('admin');
    const seen = [];
    page.on('request', (request) => seen.push(request.url()));
    await openSignedIn(page, session.token, '/incidents');

    for (const url of seen) {
      expect(url).not.toContain(session.token);
      expect(url.toLowerCase()).not.toContain('authorization');
    }
    expect(page.url()).not.toContain(session.token);
  });
});

test('web origin serves the production build entry', async ({ page }) => {
  const response = await page.goto(webUrl('/login'), { waitUntil: 'domcontentloaded' });
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toContain('<div id="root">');
  expect(html).toContain('/assets/');
});
