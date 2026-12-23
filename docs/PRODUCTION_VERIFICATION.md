# IncidentFlow release verification

## Initial frontend release

On 23 December 2026, Vercel published [IncidentFlow](https://incidentflow-saivenkatakrishna13.vercel.app) from GitHub main at `cb30388`. The Vite project uses `client` as its root. The project setting requested Node 22.x, while the first deployment reported Node 26.x under the package's engine range.

HTTP checks returned 200 for the React entry document at `/`, `/login`, `/dashboard` and `/incidents`, plus the entry JavaScript and CSS. Authenticated pages still require a working API.

## Connected release

On 23 December 2026, Render deployed commit `49fdfb6` to the free Oregon service. The first launch failed because the API could not connect to Atlas. After adding the two approved outbound ranges and redeploying, [the API health endpoint](https://incidentflow-api-cvga.onrender.com/api/v1/health) returned HTTP 200 with a connected database. The [Vercel status page](https://incidentflow-saivenkatakrishna13.vercel.app/status) showed all systems operational.

## Local results

Freebuff reported these checks using a disposable local database. The production-mode preflight returned HTTP 204 with the configured origin, PATCH and authorization support. A different origin did not receive matching CORS permission.

| Suite                                  | Result                                                                                                                                           | Status |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| `npm run lint`                         | exit 0                                                                                                                                           | PASS   |
| `npm run format:check`                 | exit 0                                                                                                                                           | PASS   |
| `npm --prefix client test`             | 19 tests, 19 pass, 0 fail, 0 skipped                                                                                                             | PASS   |
| `env -u PORT npm --prefix server test` | 290 tests, 290 pass, 0 fail, 0 skipped                                                                                                           | PASS   |
| `npm run build`                        | Built in 291 ms. Main chunk 428.59 kB (136.79 kB gzip); Three.js chunk `ServiceNetworkCanvas` 571.08 kB (142.37 kB gzip); one chunk-size warning | PASS   |
| `npm --prefix tests/e2e test`          | 90 tests, 90 pass, 0 fail, 0 skipped (2.4 min)                                                                                                   | PASS   |

The Chromium suite used a temporary application copy and replica set. The 3D scene loads lazily. At this baseline, all client requests timed out after 10 seconds.

## Proxy and rate limits

Start with `TRUST_PROXY_HOPS=0`. On a direct local connection, varying forwarded addresses did not change the quota. The eleventh login attempt returned 429. With one trusted hop and no actual proxy, the local server accepted the supplied addresses as distinct clients. This test cannot establish how Render handles forwarded headers.

Behind a proxy, the default can group users under the same login or registration quota. Verify the actual request path and independent quotas before enabling proxy trust. Follow the [proxy checks](DEPLOYMENT.md#verify-the-proxy-before-opening-access). Counters reset on process restart.

## Live verification results

- Unauthenticated requests to incidents, engineers, dashboard statistics and the current user endpoint returned HTTP 401.
- An unknown route returned 404. Malformed JSON returned 400 without a stack trace.
- CORS preflight returned 204 for PATCH with authorization. Only the configured Vercel origin appeared in the allow-origin header, including when the request came from an unrelated origin.
- Chromium loaded the landing, login, registration and status pages. Signed-out requests to the dashboard and incident creation page redirected to login. No page exceptions, HTTP errors or horizontal overflow appeared in these checks at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 pixels.

## Phase 8C live verification

Freebuff ran the following production checks on 23 December 2026 using Chromium and fictional test data. The results describe the release before the corrections below. The local regression suite was rerun independently after review.

### Availability and configuration

- The entry document returned 200 for `/`, `/login`, `/register` and `/status`. Signed-out requests to `/dashboard`, `/incidents`, `/incidents/new` and `/incidents/:id` returned the entry document and then redirected to `/login` with the `returnTo` parameter. A refresh on the login page kept the login page.
- The status page showed the API as operational and reported the live database connection.
- `GET /api/v1/health` returned 200 with `status: healthy` and `database: connected`. An unknown API route returned 404. Protected routes returned 401 without a token.
- Static assets returned 200. The entry script is 428,613 bytes (139,464 bytes over the wire), the CSS is 55,676 bytes (10,920 bytes) and the lazy 3D chunk is 145,730 bytes.
- The deployed bundle calls only `https://incidentflow-api-cvga.onrender.com/api/v1`. The landing page makes no API request. No browser request used a localhost address.

### Free plan cold start

After more than 15 minutes without traffic, the first health request needed 17.5 seconds (connection setup 35 ms). The next three requests took 1.15 s, 0.65 s and 0.34 s. The service reported 24 seconds of uptime when it answered.

The client timeout was 10 seconds in the deployed build. This produced a real first-visit problem:

- The first sign-in or registration attempt could time out while the API was still starting.
- A registration request still reached the server after the client gave up. The account was created even though the page reported a failure, and a retry returned a duplicate-email conflict.

The revised client starts a health check as the authentication form opens. Login and registration wait up to 65 seconds. Health checks now use the same timeout. Other requests retain the 10-second default. If registration loses its response, the form recommends trying sign-in before resubmitting. It never automatically repeats the registration.

### Live workflow with fictional data

Test records use the `example.com` domain, the `QA-8C` title prefix and the `QA Eight Cee` name prefix. No existing user or incident was changed or deleted, no administrator account was created and no Atlas setting was changed.

| Step                                                          | Result                                                    |
| ------------------------------------------------------------- | --------------------------------------------------------- |
| Registration through the UI                                   | PASS. HTTP 201, one request, dashboard reached.           |
| Default role, response fields, trimmed name                   | PASS. `engineer` role, no password or hash field in JSON. |
| Password in URL                                               | PASS. Absent.                                             |
| Client-side validation (empty, invalid email, short password) | PASS. Errors shown, no request sent.                      |
| Password visibility toggle and byte counter                   | PASS.                                                     |
| Sign out, session storage cleanup, protected route redirect   | PASS.                                                     |
| Sign in with `returnTo`, session restore after refresh        | PASS.                                                     |
| Direct deep link to a protected route while signed in         | PASS.                                                     |
| Incident creation through the UI                              | PASS. One request, INC-0001, Reported, P1, reporter set.  |
| Dashboard totals after creation and resolution                | PASS. Total, active, active P1 and resolved matched.      |
| Edit details, priority change, activity entries               | PASS. Persisted and recorded in the timeline.             |
| Assignment to the second engineer                             | PASS. Assignee and activity entry shown.                  |
| Status flow Reported → Investigating → Monitoring → Resolved  | PASS. Each transition confirmed through its dialog.       |
| Comment with multiline text, author and single occurrence     | PASS.                                                     |
| Resolution notes, resolver and resolved time                  | PASS. Edit action disabled while resolved.                |
| Reopen with a reason, resolution section cleared              | PASS. Previous resolution stayed in the timeline.         |
| Final monitoring and resolution                               | PASS. Both incidents stayed resolved.                     |
| Search by `QA-8C`, status filter, no-results state            | PASS. URL state kept.                                     |

### Two-user permission behaviour

- The second engineer could open the incident, read the full record and add comments.
- The second engineer saw no status change or resolve action while not assigned. The UI showed only the permitted actions, and the backend rules matched them in the isolated suite.
- The reporter could edit details, change priority, assign the incident and reopen it after resolution.
- The assignee could start the investigation, move to monitoring and resolve.
- The live run used engineer accounts only. Administrator and forbidden cases are covered by the isolated suite.

### Responsive layout

- Public pages: 4 pages at 9 viewport widths from 320 × 568 to 1920 × 1080. No horizontal overflow, no page exception, no failed request.
- Signed-in pages: dashboard, incident list, incident detail and incident creation at the same 9 widths, 36 views. No horizontal overflow.
- The incident list used cards below 1280 px and a table from 1280 px. The sidebar appeared from 768 px. The mobile navigation opened, closed with Escape and returned focus to its button.
- The assignment dialog stayed inside the viewport, moved focus inside and returned focus on Escape.
- Both themes rendered. The theme choice persisted after a refresh.

### Accessibility

`axe-core` 4.10.2 (WCAG 2.0 and 2.1, levels A and AA) ran in Chromium on 8 signed-in page states and on the public pages.

- One violation appeared on every page: `aria-prohibited-attr` on the notification container, which used `aria-label` without a role. The local correction adds `role="region"`.
- The light theme failed the contrast check for the priority descriptor text, because the text used 85% opacity on a light surface. The local correction removes the reduced opacity.
- After the corrections, the same 8 signed-in states and the public pages reported zero violations.
- Keyboard checks passed: logical tab order, visible focus ring, dialog focus handling, Escape behaviour and accessible dialog names.
- These findings apply to the original production build.

### Motion and 3D

- The desktop landing page rendered the WebGL network scene; the desktop canvas and the animated signals were present.
- Phone widths and reduced-motion preferences used the SVG fallback. The scene also falls back when WebGL is unavailable.
- The animation loop stops when the page is hidden or the scene leaves the viewport, and the scene is disposed when the page unmounts.

### Performance observations

These are synthetic measurements in headless Chromium at 1440 × 900 on this machine. They are not a network benchmark.

| Run        | TTFB   | LCP     | CLS | Load event |
| ---------- | ------ | ------- | --- | ---------- |
| Cold cache | 858 ms | 1684 ms | 0   | 1307 ms    |
| Warm cache | 373 ms | 1112 ms | 0   | 512 ms     |

The first contentful paint value was not captured in these runs. The landing page made 8 requests and no API request. The incident pages made no duplicate API requests and no console errors appeared.

### Corrections implemented

| Severity | File                                                 | Correction                                                                                                   | Regression test                         |
| -------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| MEDIUM   | `client/src/api/axios.js`                            | Login and registration allow 65 seconds for startup.                                                         | Slow sign-in test in `70-forms-errors`. |
| MEDIUM   | `client/src/api/health.js`, `layouts/AuthLayout.jsx` | The sign-in and registration layout sends one health request to wake a sleeping API while the visitor types. | Warm-up test in `80-responsive-a11y`.   |
| LOW      | `client/src/utils/errors.js`                         | The offline message explains possible startup delays.                                                        | Covered by the existing recovery test.  |
| MEDIUM   | `client/src/toast/ToastProvider.jsx`                 | The notification container is a labelled `region`, so the ARIA label is valid.                               | Landmark test in `80-responsive-a11y`.  |
| LOW      | `client/src/components/common/PriorityBadge.jsx`     | Priority descriptors use full opacity, which meets the light-theme contrast threshold.                       | Opacity test in `80-responsive-a11y`.   |

The registration page also handles uncertain submission outcomes. The lost-response test checks the recovery message and verifies that the browser sent exactly one registration request.

### Regression after the corrections

| Suite                                          | Result                                             | Status |
| ---------------------------------------------- | -------------------------------------------------- | ------ |
| `npm run lint`                                 | exit 0                                             | PASS   |
| `npm run format:check`                         | exit 0                                             | PASS   |
| `npm --prefix client test`                     | 19 tests, 19 pass, 0 fail                          | PASS   |
| `env -u PORT npm --prefix server test`         | 290 tests, 290 pass, 0 fail                        | PASS   |
| `npm run build`                                | exit 0, one chunk-size warning                     | PASS   |
| `npm --prefix tests/e2e test`                  | 94 tests, 94 pass, 0 fail (90 existing plus 4 new) | PASS   |
| `node --test server/checks/auth.mongo.js`      | 1 test, 1 pass (disposable local database)         | PASS   |
| `node --test server/checks/incidents.mongo.js` | 3 tests, 3 pass (disposable local replica set)     | PASS   |

### Production records created

- Freebuff reported four fictional engineer accounts, exceeding the two originally proposed. Two share a display name. A registration succeeded after a client timeout. A repeat submission for that email returned a conflict. No accounts were deleted during review.
- Two incidents, `INC-0001` and `INC-0002`. Both are resolved.
- One comment, and the normal activity entries from the status, priority, assignment and resolution changes.
- No administrator account, no role change and no Atlas change.

### Remaining limitations

- The local slow-response test simulates 12 seconds of additional latency. Actual startup time varies and can exceed the timeout.
- The free Render plan still stops after inactivity. The warm-up shortens the first-visit delay but cannot remove it.
- `TRUST_PROXY_HOPS` stays `0`. All visitors can share one rate-limit key. Independent quotas behind Render remain unverified.
- Administrator workflows were tested only in isolation.
- The registration and login counters are per process, so they reset when Render restarts the service.

## Phase 8C follow-up review

Freebuff ran a read-only production review and a full local regression pass on 23 December 2026. No production account, incident or setting was changed during this review.

### Live read-only results

- `GET /api/v1/health` returned 200 with `status: healthy` and `database: connected`. Warm health responses took 0.79 s, 0.71 s, 1.15 s and 0.34 s. The service reported 45 minutes of uptime.
- The Vercel entry document returned 200. The deployed entry script was 428,818 bytes and the CSS was 55,676 bytes. Both returned 200.
- The entry document returned 200 for `/`, `/login`, `/register` and `/status` at 6 viewport widths from 320 × 568 to 1920 × 1080. No horizontal overflow, console error or failed request appeared.
- Signed-out requests to `/dashboard`, `/incidents`, `/incidents/new` and a valid incident URL redirected to `/login` with the `returnTo` parameter. A refresh on `/status` kept the page.
- The status page showed `All systems operational` with API connected and MongoDB connected. No browser request used a localhost address. The landing page made no API request.
- The open production preflight still allows only the configured Vercel origin, as recorded above.

### Authenticated production workflows

The authenticated workflows in the earlier section were verified on the deployed release. This follow-up did not repeat writes because no new test-data approval was given. The production test records from that run remain unchanged: fictional `example.com` engineer accounts, incidents `INC-0001` and `INC-0002` in Resolved state, and their normal activity.

### Additional correction implemented

| Severity | File                       | Correction                                                                                                                                | Regression test                                  |
| -------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| MEDIUM   | `client/src/api/health.js` | Health requests wait up to 65 seconds, so the status page waits for a waking API instead of reporting it as unavailable after 10 seconds. | New status warm-up test in `80-responsive-a11y`. |

The previous client used the 10-second default timeout for `/health`. A free Render cold start took 17.5 seconds in the earlier run, so the first visit to the status page after inactivity showed `Backend unavailable` while the API was still starting. The health request is a read-only GET, so the longer wait adds no retry risk. The regression test delays the response by 12 seconds and checks that the page reaches the operational state.

### Regression after the follow-up correction

| Suite                                                 | Result                                             | Status |
| ----------------------------------------------------- | -------------------------------------------------- | ------ |
| `npm run lint`                                        | exit 0                                             | PASS   |
| `npm run format:check`                                | exit 0                                             | PASS   |
| `npm --prefix client test`                            | 19 tests, 19 pass, 0 fail                          | PASS   |
| `env -u PORT npm --prefix server test`                | 290 tests, 290 pass, 0 fail                        | PASS   |
| `npm run build`                                       | exit 0, one chunk-size warning                     | PASS   |
| `npm --prefix tests/e2e test`                         | 95 tests, 95 pass, 0 fail (90 existing plus 5 new) | PASS   |
| `env -u PORT node --test server/checks/auth.mongo.js` | 1 test, 1 pass (disposable local database)         | PASS   |
| `node --test server/checks/incidents.mongo.js`        | 3 tests, 3 pass (disposable local replica set)     | PASS   |

### Screenshot evidence

The [README gallery](../README.md#screenshots) uses local browser captures with fictional records. The isolated browser suite writes additional screenshots to its temporary run directory.
