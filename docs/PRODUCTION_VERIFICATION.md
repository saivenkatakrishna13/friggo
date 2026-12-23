# IncidentFlow release verification

## Initial frontend release

On 23 December 2026, Vercel published [IncidentFlow](https://incidentflow-saivenkatakrishna13.vercel.app) from GitHub main at `cb30388`. The Vite project uses `client` as its root. The project setting requested Node 22.x, while the first deployment reported Node 26.x under the package's engine range.

HTTP checks returned 200 for the React entry document at `/`, `/login`, `/dashboard` and `/incidents`, plus the entry JavaScript and CSS. Authenticated pages still require a working API.

**Backend pending.** Complete [Render and Atlas setup](DEPLOYMENT.md#2-create-the-api) and use the frontend URL above for `CLIENT_URL`. Set the production `VITE_API_BASE_URL` in Vercel and rebuild before testing login. The backend URL, health check, proxy behavior and live workflows remain unverified.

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

## Live verification checklist

The following integration checks are pending. Record the deployment date, release commit, public URLs and results after deployment.

1. `GET https://<render-host>/api/v1/health` returns `200` with `data.status`
   `healthy` and `data.database` `connected`.
2. `GET https://<render-host>/api/v1/incidents`, `/api/v1/users/engineers`,
   `/api/v1/dashboard/stats` and `/api/v1/auth/me` without a token return `401`.
3. An unknown route returns JSON `404`; malformed JSON returns `400` without
   stack traces or credential text.
4. `OPTIONS` preflight from the exact Vercel origin returns the CORS headers.
5. Browser console and network: no errors, no failed assets, all API calls go to
   the Render host with HTTPS.
6. Public pages: landing, login, register, system status.
7. Protected pages: dashboard, incident list, create, incident detail. Check
   direct navigation, refresh on a nested route, redirect when signed out,
   return navigation, logout, loading and empty states, dark/light theme,
   keyboard focus and reduced motion.
8. Incident workflow on a temporary test account, if production writes are
   approved: register, sign in, create incident, check incident number, assign,
   edit, change priority, investigate, comment, monitor, resolve with notes,
   check activity, reopen with reason, check dashboard counts, refresh, sign
   out. Follow the approved cleanup plan for fictional data.
