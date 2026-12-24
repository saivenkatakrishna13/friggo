# IncidentFlow

[Open the app](https://incidentflow-saivenkatakrishna13.vercel.app) · [System status](https://incidentflow-saivenkatakrishna13.vercel.app/status) · [API health](https://incidentflow-api-cvga.onrender.com/api/v1/health) · [Verification results](docs/PRODUCTION_VERIFICATION.md)

IncidentFlow helps an engineering team answer three questions during an outage. What broke? Who owns the investigation? What changed since the last update? Each incident keeps the affected service, priority, owner, comments and resolution history together.

![Light dashboard showing active incidents, unassigned work, a seven-day trend and recent reports](docs/screenshots/07-dashboard-light.png)

_The dashboard and gallery use fictional incidents from a local test environment._

## Try an incident from start to finish

> **Shared demo.** All registered users can see the same incidents. Use fictional details and work only on your own reports. The free API can take a minute to wake. If registration times out, wait and try signing in with the same email before submitting again.

1. Open [registration](https://incidentflow-saivenkatakrishna13.vercel.app/register). New users join as engineers. Sign in if you already have an account.
2. Select **New incident**. Report a fictional checkout slowdown, choose a priority and category, name the affected service and assign it to yourself.
3. Open the incident, move it from **Reported** to **Investigating** and add a comment describing what you checked.
4. Move to **Monitoring**. Once the service is stable, select **Resolve incident** and record the fix.
5. Reopen the incident with a reason to simulate a recurrence. It returns to **Investigating**. The timeline retains the previous resolution. Monitor and resolve it again to finish the demo.
6. Search for the incident number and check the dashboard totals. Try the status, priority, category, assignee, reporter and date filters. The URL preserves your list view.

### Who can do what?

| Person        | Access                                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------------------------- |
| Any engineer  | Report, view and comment on incidents. Claim unassigned work.                                               |
| Reporter      | Edit active reports, change priority, assign or reassign an engineer and reopen resolved incidents.         |
| Assignee      | Edit active incidents, change priority, unassign themselves, advance the investigation, resolve and reopen. |
| Administrator | Manage incidents and assignments across the team, subject to workflow rules.                                |

The server checks [permissions](server/src/utils/incidentPermissions.js) on writes. Public signup cannot grant administrator access. An investigation needs an active assignee.

## Screenshots

| Filtered incident list                                                                       | Recording a resolution                                                                   |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| ![List filtered by status and priority](docs/screenshots/10-incident-list-filtered-dark.png) | ![Resolution dialog with required notes](docs/screenshots/17-resolution-dialog-dark.png) |

<details>
<summary>Incident history, landing page and mobile views</summary>

![Incident lifecycle, activity timeline and assignment details](docs/screenshots/13-incident-detail-dark.png)

![Landing page showing the service network visualization](docs/screenshots/01-landing-desktop-dark.png)

<img src="docs/screenshots/08-dashboard-mobile-dark.png" alt="Dashboard cards on a phone" width="260"> <img src="docs/screenshots/21-incident-detail-mobile-dark.png" alt="Incident lifecycle on a phone" width="260">

</details>

## Architecture

```mermaid
flowchart LR
    V[Vercel] -->|React app and assets| B[Browser]
    B -->|HTTPS and JSON| R[Express API on Render]
    R -->|Mongoose| M[(MongoDB Atlas)]
```

- **[Client](client/src)** uses React, Vite, React Router, TanStack Query, Axios and Tailwind CSS. The landing page loads Three.js separately and offers an SVG fallback. The app supports light and dark themes.
- **[Server](server/src)** uses Node.js and Express. Routes apply authentication and Zod validation before controllers call services. Passwords use bcrypt. The browser keeps its JWT in session storage and sends it as a bearer token.
- **[Data model](server/src/models)** links incidents to a reporter and optional assignee. Each activity references an incident and an actor. An atomic counter allocates readable incident numbers. Transactions keep incident changes and their history together. This requires a replica set.
- **Concurrent edits** carry a version number. A stale edit returns HTTP 409 so the user can review newer data before resubmitting.
- **Queries** use indexes for recent incidents and assignment filters. The dashboard computes totals and recent incidents in one aggregation. Numbered pages support direct navigation but can shift after inserts. For sequential API reads, start with `?cursor=start&limit=10`, then pass `data.pagination.nextCursor` as `cursor` until null. Keep filters and sorting unchanged.

## Run locally

Use Node.js 22.12 or later on the 22.x line, npm 10+ and a MongoDB replica set. A standalone MongoDB server can pass the health check but cannot commit incident transactions.

```sh
git clone https://github.com/saivenkatakrishna13/friggo.git
cd friggo
npm run install:all
cp -n server/.env.example server/.env
cp -n client/.env.example client/.env
```

For Atlas, allow your development IP and use a database user restricted to your own development database. Alternatively, start a local replica set in another terminal with a fresh data directory and port 27017 available.

```sh
mongod --dbpath "$(mktemp -d)" --replSet rs0 --bind_ip 127.0.0.1 --port 27017
```

Initialize that new local server once with `mongosh --eval 'rs.initiate()'` and wait for it to become primary. The temporary directory is for disposable development data.

Generate a private signing secret with `openssl rand -hex 32` and copy the result into the server file. Never commit secrets or put them in browser variables.

| File        | Variable          | Local setting                                                                                |
| ----------- | ----------------- | -------------------------------------------------------------------------------------------- |
| server/.env | NODE_ENV          | development                                                                                  |
| server/.env | PORT              | 5001                                                                                         |
| server/.env | CLIENT_URL        | http://localhost:5173                                                                        |
| server/.env | MONGODB_URI       | `mongodb://127.0.0.1:27017/incidentflow?replicaSet=rs0` or your Atlas URI with database name |
| server/.env | JWT_SECRET        | Generated 64-character hex value                                                             |
| server/.env | JWT_EXPIRES_IN    | 1h                                                                                           |
| server/.env | TRUST_PROXY_HOPS  | 0 for direct connections                                                                     |
| client/.env | VITE_API_BASE_URL | http://localhost:5001/api/v1                                                                 |

Process variables take precedence on the server except for the development port in `server/.env`. Run the following from the project root.

```sh
npm run dev
```

Open [the local app](http://localhost:5173) and [check database connectivity](http://localhost:5001/api/v1/health). For CORS errors, match the browser origin to `CLIENT_URL`. For authentication errors, check the signing secret, restart the API after configuration changes and sign in again. See the [deployment guide](docs/DEPLOYMENT.md) for hosting and rollback.

## API reference

Paths below use the `/api/v1` prefix. Health, registration and login are public. Other routes require `Authorization: Bearer <access-token>`.

| Method     | Path                                                                          | Purpose                                           |
| ---------- | ----------------------------------------------------------------------------- | ------------------------------------------------- |
| GET        | `/health`                                                                     | API and database status                           |
| POST       | `/auth/register`, `/auth/login`                                               | Create an account or start a session              |
| GET        | `/auth/me`, `/users/engineers`                                                | Current profile and active engineers              |
| GET        | `/dashboard/stats`                                                            | Counts, distributions, trend and recent incidents |
| GET, POST  | `/incidents`                                                                  | List or create incidents                          |
| GET, PATCH | `/incidents/:id`                                                              | Read or edit details                              |
| PATCH      | `/incidents/:id/assignee`, `/incidents/:id/priority`, `/incidents/:id/status` | Update ownership, urgency or workflow             |
| GET        | `/incidents/:id/activities`                                                   | Read history                                      |
| POST       | `/incidents/:id/comments`                                                     | Add a comment                                     |
| POST       | `/incidents/:id/resolve`, `/incidents/:id/reopen`                             | Supply `resolutionNotes` or a reopening `reason`  |

Include the current `version` from the incident response in PATCH, resolve and reopen requests. See [routes](server/src/routes) and [validation schemas](server/src/validators) for payloads.

## Testing

Run from the repository root in a POSIX shell. Unsetting an inherited `PORT` avoids invalid test overrides.

```sh
npm run lint
npm run format:check
npm run build
npm --prefix client test
env -u PORT npm --prefix server test
```

The authentication check requires a disposable local MongoDB instance on port 27017. It creates and drops its own test database. The incident checks and [browser suite](tests/e2e/README.md) start their own temporary replica sets using `mongod` on PATH. Keep tests isolated from production.

```sh
env -u PORT node --test server/checks/auth.mongo.js
env -u PORT node --test server/checks/incidents.mongo.js
npm ci --prefix tests/e2e
(cd tests/e2e && npx playwright install chromium && npm test)
```

## Code0 development experience

I used Code0 (CodeZero) for planning, review, implementation and testing. The [activity log](docs/AI_USAGE.md) describes the checks and outcomes.

### Planning and review

1. **Data modeling.** Code0 planned the user, incident and activity models, covering references, indexes, password protection, optimistic concurrency and offline tests.
2. **Resolution validation.** Code0 flagged a difference between synchronous and asynchronous validation. An independent check reproduced it, and schema validators now enforce the resolution fields.
3. **Pagination and dashboard review.** Code0 identified shifting pages, separate dashboard reads and a faulty pagination test. Local database tests checked cursor behavior and dashboard counts after workflow changes.

### Implementation and testing

4. **Database models.** Code0 implemented the User, Incident and IncidentActivity models, shared constants and offline tests.
5. **Registration and sign-in.** Code0 added password hashing, access tokens, request validation and rate limits, with tests for invalid credentials, permissions and repeated login attempts.
6. **Search and dashboard.** Code0 added incident filtering, pagination and the dashboard service, with API tests.
7. **Workflow and interface.** Code0 built the action dialogs and activity timeline and checked role permissions against a mock API. It also improved keyboard focus, mobile inputs and 3D lighting, and captured screenshots with fictional data.
8. **Browser and deployment checks.** Code0 used Chromium to check sign-in redirects, incident workflows and the live database status.

Codex reviewed changes, corrected defects, ran independent checks and prepared the deployment and submission documentation.
## Known limitations

- Engineers report incidents manually. The health page checks IncidentFlow itself. It does not monitor external services.
- This demo has a single shared team. Separate company workspaces, private incident visibility and an admin promotion UI are outside its scope.
- Free hosting can delay the first response. In-memory rate limits reset on restart and users behind the hosting proxy may share quotas.
- Browser automation covers Chromium with emulated mobile sizes. Other browsers and physical devices remain unverified. The lazy 3D bundle still triggers a build-size warning.
