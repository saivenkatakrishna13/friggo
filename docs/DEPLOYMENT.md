# Deploy IncidentFlow

The browser loads the React app from Vercel and sends API requests directly to Render. The Express service uses MongoDB Atlas. Choose a replica set that supports transactions for incident and activity writes.

## 1. Prepare the frontend

Import the GitHub repository into Vercel, select `client` as the root directory and use Node 22.x. Reserve the production domain so you know the exact origin to allow on Render. If the first build runs before the API is available, rebuild in step 3.

The checked-in [Vercel configuration](../client/vercel.json) runs `npm ci` once, builds with `npm run build` and serves `dist`. Its [Vite SPA rewrite](https://vercel.com/docs/frameworks/frontend/vite) sends nested routes to React Router.

## 2. Create the API

Create a [Render Blueprint](https://render.com/docs/blueprint-spec) from [render.yaml](../render.yaml) on the main branch. Select a region near the database if available. The web service uses Node 22.x, runs `npm ci --omit=dev` in `server` and starts with `npm start`. Render assigns `PORT`. The Blueprint sets production mode and a one-hour token lifetime.

Enter the following values in Render. Keep secrets out of Git, build logs and frontend variables.

| Variable           | Value                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `CLIENT_URL`       | The exact production origin, such as `https://example.vercel.app`, with no path or query                                             |
| `MONGODB_URI`      | Atlas driver URI including the database name and percent-encoded credentials for a user with read/write access only to that database |
| `JWT_SECRET`       | A unique secret generated locally with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`                    |
| `TRUST_PROXY_HOPS` | Start with `0`. Complete the proxy check below before opening access to users.                                                       |

Copy the service's [outbound CIDR ranges](https://render.com/docs/outbound-ip-addresses) from Connect → Outbound. Have the Atlas owner allow only the required ranges. These ranges can be shared with other services. Keep database credentials private and avoid unrestricted network access. Retry the deployment if it started before Atlas allowed the connection.

Check `https://<service>.onrender.com/api/v1/health`. Expect HTTP 200 and a connected database. A disconnected database returns 503. This [health check](https://render.com/docs/health-checks) does not exercise authentication. The server validates JWT settings when authentication uses them.

### Verify the proxy before opening access

With `TRUST_PROXY_HOPS=0`, Express uses the socket address. Users behind a shared proxy may share login and registration limits. Verify the actual request path with the hosting provider. Enable `1` only when every path goes through a trusted proxy that puts the real client IP at the rightmost end of `X-Forwarded-For`, and direct access cannot bypass it. See [Express proxy guidance](https://expressjs.com/guide/behind-proxies/).

After changing the setting in Render, redeploy. From two distinct public IPs, send an empty JSON object to `POST /api/v1/auth/login` on a staging instance. Expect 400 and inspect the RateLimit response header. A second request from the first IP should decrement only its own quota. If the counters are shared, keep the service private while investigating the proxy chain. The app supports zero or one trusted hop. Rate limits reset on restart and require a shared store before scaling to multiple instances.

## 3. Connect Vercel to the API

Set `VITE_API_BASE_URL` for Production to the Render HTTPS URL plus `/api/v1`, without a trailing slash. Redeploy Vercel because Vite embeds the URL at build time. Treat all `VITE_` variables as public.

Confirm that Render's `CLIENT_URL` matches the final Vercel origin. Redeploy Render after any correction. The API allows one browser origin. Use a separate API and isolated database for previews that need authentication.

## 4. Verify the release

1. Check that unauthenticated `GET /api/v1/incidents` returns 401.
2. Open the production frontend and check that scripts and styles load. Register a test account, sign out and sign back in. Confirm the browser sends requests to Render without CORS or mixed-content errors.
3. Refresh `/dashboard` and an incident detail URL in the signed-in tab. A routing 404 indicates a Vercel root or rewrite issue. A new tab may require signing in because the token lives in session storage.
4. Create a test incident, assign it to yourself, move it through investigating and monitoring, add a comment and resolve it with notes. Refresh and check the activity history.
5. Sign out and confirm the session token is gone. Check service logs for errors without copying credentials or tokens.

## Troubleshooting and rollback

- For database timeouts, check outbound ranges and the Atlas network list. For authentication failures, check the database user and URI encoding.
- If the browser calls Vercel for API requests, check the production API base URL and rebuild. A [free Render service](https://render.com/docs/free) may need time to wake after being idle.
- If a release fails, restore the previous known-good deployment on the affected platform. Restore matching configuration from secure storage and repeat the release checks. Code rollback does not undo database writes.
