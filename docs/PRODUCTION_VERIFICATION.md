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

The Chromium suite used a temporary application copy and replica set. The 3D scene loads lazily. The client timeout is 10 seconds, so check retry behavior after the hosted API has been idle.

## Proxy and rate limits

Start with `TRUST_PROXY_HOPS=0`. On a direct local connection, varying forwarded addresses did not change the quota. The eleventh login attempt returned 429. With one trusted hop and no actual proxy, the local server accepted the supplied addresses as distinct clients. This test cannot establish how Render handles forwarded headers.

Behind a proxy, the default can group users under the same login or registration quota. Verify the actual request path and independent quotas before enabling proxy trust. Follow the [proxy checks](DEPLOYMENT.md#verify-the-proxy-before-opening-access). Counters reset on process restart.

## Live verification results

- Unauthenticated requests to incidents, engineers, dashboard statistics and the current user endpoint returned HTTP 401.
- An unknown route returned 404. Malformed JSON returned 400 without a stack trace.
- CORS preflight returned 204 for PATCH with authorization. Only the configured Vercel origin appeared in the allow-origin header, including when the request came from an unrelated origin.
- Chromium loaded the landing, login, registration and status pages. Signed-out requests to the dashboard and incident creation page redirected to login. No page exceptions, HTTP errors or horizontal overflow appeared in these checks at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 pixels.

## Pending verification

The live smoke test created no accounts or incidents. Sign-in, incident changes, activity history and authenticated layouts have isolated local coverage. Verify them on the live service only with approved test data. Independent rate-limit quotas behind Render remain unverified.
