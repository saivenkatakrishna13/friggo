# IncidentFlow

Cloud incident management system for engineering teams. Report, assign, investigate, monitor and
resolve production incidents from one place.

> **Current status:** The backend supports registration, login and authenticated profile lookup.
> The app currently displays the [system status page](#current-implementation-status).

## Problem statement

During a production incident, engineering teams often coordinate across chat messages, spreadsheets
and ad-hoc notes. This makes ownership unclear, slows down investigation and leaves little history
for later review.

IncidentFlow gives teams one shared system to record an incident, assign an owner, track
investigation progress, monitor status and capture the resolution.

## Planned features

The following user-facing features are planned for later phases.

- Registration, login and logout screens
- Role-based access control (for example: admin, engineer)
- Incident reporting with severity and status tracking
- Incident assignment to team members
- Investigation timeline and notes
- Incident monitoring and resolution workflow
- Dashboard statistics and incident management pages

## Technology stack

### Frontend

- React with Vite (JavaScript, JSX)
- Tailwind CSS v4 (with the `@tailwindcss/vite` plugin)
- shadcn/ui components (Button, Card, Badge)
- Lucide React icons
- React Router
- Axios
- TanStack React Query

### Backend

- Node.js with ES modules
- Express.js
- MongoDB with Mongoose
- dotenv, cors, helmet, morgan
- nodemon (development only)

### Development tools

- npm
- ESLint (separate flat configs for client and server)
- Prettier (one shared config at the project root)
- Concurrently

## Architecture overview

```
Browser (React + Vite, port 5173)
   │  Axios instance, base URL from VITE_API_BASE_URL
   ▼
Express API (port 5001, prefix /api/v1)
   ├── app.js        middleware, routes, 404 and error handling
   ├── server.js     env validation, database connection, startup, graceful shutdown
   └── config/       env.js (validated environment), db.js (Mongoose connection state)
   ▼
MongoDB (local or Atlas)
```

- `app.js` only configures and exports the Express app. `server.js` connects to MongoDB and starts
  the HTTP server after the connection succeeds.
- All API responses use one shape. Success: `{ "success": true, "message": "...", "data": {...} }`.
  Error: `{ "success": false, "message": "...", "errors": [] }`.
- The health endpoint reads the live Mongoose connection state. It returns HTTP 503 when MongoDB is
  not connected.
- The frontend calls the API through one Axios instance in `client/src/api/axios.js`. Errors are
  converted into `ApiClientError` objects with status and message details for the UI.

## Folder structure

```
friggo/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── api/                 axios.js, health.js
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── ui/             shadcn/ui: button, card, badge
│   │   │   ├── common/         StatusItem
│   │   │   └── layout/
│   │   ├── hooks/              useHealthStatus
│   │   ├── layouts/            MainLayout
│   │   ├── lib/                utils.js (cn), queryClient.js
│   │   ├── pages/              SystemStatusPage, NotFoundPage
│   │   ├── routes/             AppRoutes
│   │   ├── utils/              format.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── .env.example
│   ├── components.json
│   ├── eslint.config.js
│   ├── index.html
│   ├── jsconfig.json
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── config/             db.js, env.js
│   │   ├── controllers/
│   │   ├── middleware/         errorHandler.js, notFound.js
│   │   ├── models/
│   │   ├── routes/             health.routes.js
│   │   ├── services/
│   │   ├── utils/              ApiError.js, ApiResponse.js
│   │   ├── app.js
│   │   └── server.js
│   ├── .env.example
│   ├── eslint.config.js
│   └── package.json
├── docs/
│   └── AI_USAGE.md
├── .gitignore
├── .prettierrc
├── .prettierignore
├── package.json
└── README.md
```

## Prerequisites

- Node.js `^20.19.0 || >=22.12.0` (required by the installed Vite version). Node.js 22.12 or newer
  within the Node 22 release line is recommended (checked with v22.20.0)
- npm 10 or newer
- MongoDB 6 or newer as a local replica set or a MongoDB Atlas cluster

## Installation

```bash
npm run install:all
```

This installs the root, client and server dependencies.

## Environment setup

1. Copy `server/.env.example` to `server/.env` and set your values. You can use a local MongoDB
   instance or a MongoDB Atlas cluster. For authentication, set `JWT_SECRET` to the output of
   `openssl rand -hex 32`. Keep this value private. `JWT_EXPIRES_IN` defaults to `1h`.
2. Copy `client/.env.example` to `client/.env`.
3. For local incident writes, start an initialized MongoDB replica set before the API server. For MongoDB Atlas, make sure your
   current IP address is allowed in the Atlas network access list and use your own connection
   string.
4. Run the application from the project root:

```bash
npm run dev
```

The client runs at http://localhost:5173 and the API runs at http://localhost:5001. Open
http://localhost:5173 to see the system status page.

## Environment configuration

### Server (`server/.env`)

Copy `server/.env.example` to `server/.env` and adjust the values. Keep real credentials only in
`server/.env`. The file is ignored by Git and must never be committed or shared.

| Variable      | Required | Default                 | Description                                                          |
| ------------- | -------- | ----------------------- | -------------------------------------------------------------------- |
| `PORT`        | No       | `5001`                  | Port for the Express API                                             |
| `NODE_ENV`    | No       | `development`           | `development`, `production` or `test`                                |
| `MONGODB_URI` | Yes      | —                       | `mongodb://` for local MongoDB or `mongodb+srv://` for MongoDB Atlas |
| `CLIENT_URL`  | No       | `http://localhost:5173` | Allowed CORS origin (HTTP or HTTPS origin only)                      |

Example local MongoDB values:

```env
PORT=5001
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/incidentflow
CLIENT_URL=http://localhost:5173
```

Example MongoDB Atlas values. Replace every placeholder with your own values:

```env
PORT=5001
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-host>/<database-name>?retryWrites=true&w=majority
CLIENT_URL=http://localhost:5173
```

The server validates these variables at startup and stops with a clear message when a value is
missing or invalid:

- `NODE_ENV` must be `development`, `test` or `production`.
- `PORT` must be a number between 1 and 65535.
- `MONGODB_URI` must be present and start with `mongodb://` or `mongodb+srv://`.
- `CLIENT_URL` must be a valid HTTP or HTTPS origin, for example `http://localhost:5173`.

#### Environment variable precedence

Process environment variables (shell, process manager or deployment platform) take priority over
`server/.env`. The `.env` file only fills variables that are not set in the process environment.
This rule applies in production and in test, so deployments and tests stay in control.

Development has one exception: when `NODE_ENV` is `development`, the `PORT` value from
`server/.env` takes priority over an inherited process `PORT`. This keeps the local backend on port
5001 even when another tool exports a different `PORT`. All other process environment variables keep
their priority in development. To change the local API port, edit the `PORT` value in
`server/.env`. The client port 5173 is set in `client/vite.config.js`.

With `NODE_ENV=test`, the process environment has full priority. Tests can set `PORT`,
`MONGODB_URI` and `CLIENT_URL` without changing `server/.env`.

#### Credential and log safety

- The server never logs `MONGODB_URI`, `.env` values or database credentials.
- Database startup failures print a safe message for the failure type: authentication, timeout,
  DNS resolution, network connectivity or an unexpected error.
- Error logs contain only the error name, HTTP status code, request method and request path. Request
  bodies, authorization headers, cookies, query parameters and raw error messages are not logged.
- Malformed JSON returns HTTP 400 without logging the submitted data.
- `.env` files are ignored by Git. `.env.example` files are tracked and contain placeholders only.

### Client (`client/.env`)

Copy `client/.env.example` to `client/.env`.

| Variable            | Default                        | Description          |
| ------------------- | ------------------------------ | -------------------- |
| `VITE_API_BASE_URL` | `http://localhost:5001/api/v1` | Base URL for the API |

`.env` files are ignored by Git. `.env.example` files are tracked. The Vite development server
uses port 5173 with strict port checking, so it fails fast when port 5173 is already in use.

## Development commands

Run all commands from the project root.

| Command                | Description                                              |
| ---------------------- | -------------------------------------------------------- |
| `npm run install:all`  | Install root, client and server dependencies             |
| `npm run dev`          | Start client (port 5173) and server (port 5001) together |
| `npm run client`       | Start the Vite development server                        |
| `npm run server`       | Start the Express development server with nodemon        |
| `npm run build`        | Create the frontend production build in `client/dist`    |
| `npm run lint`         | Lint client and server                                   |
| `npm run format`       | Format project files with Prettier                       |
| `npm run format:check` | Check formatting without changing files                  |

The frontend runs at http://localhost:5173. The backend runs at http://localhost:5001.

## Health API

### `GET /api/v1/health`

Returns the live status of the API and the MongoDB connection.

Success response (HTTP 200):

```json
{
  "success": true,
  "message": "IncidentFlow API is running",
  "data": {
    "status": "healthy",
    "database": "connected",
    "timestamp": "2026-01-01T00:00:00.000Z",
    "uptime": 123
  }
}
```

When MongoDB is not connected, the endpoint returns HTTP 503:

```json
{
  "success": false,
  "message": "Database is disconnected. IncidentFlow API is not ready.",
  "errors": []
}
```

### Unknown routes

Unknown API routes return JSON with HTTP 404:

```json
{
  "success": false,
  "message": "Resource not found",
  "errors": []
}
```

## Authentication API

- `POST /api/v1/auth/register` accepts JSON with name, email and password. New accounts get
  the engineer role. A duplicate email returns 409.
- `POST /api/v1/auth/login` accepts email and password. Both endpoints return
  `data.user` and `data.accessToken` on success.
- `GET /api/v1/auth/me` requires `Authorization: Bearer <accessToken>` and returns the current
  profile. Deactivated users lose access. Tokens otherwise remain valid until expiration.

Registration allows 5 attempts per hour per IP and login allows 10 per 15 minutes per IP.
Counters are local to each server process.

Run `npm --prefix server test` for the isolated suite. To test persistence, start a local
MongoDB instance on port 27017 and run `node --test server/checks/auth.mongo.js`. This check
uses a randomly named local database and removes it afterward. It never uses the Atlas URI.

## Current implementation status

Implemented in Phase 1:

- Express app with JSON and URL-encoded parsing, CORS, Helmet, Morgan (development only),
  centralized error handling and JSON 404 handling
- MongoDB connection with Mongoose, environment validation, startup checks and graceful shutdown
  for SIGINT and SIGTERM
- `GET /api/v1/health` with live database status and HTTP 503 when the database is unavailable
- Reusable `ApiError` class and success response helper
- React frontend with Vite, Tailwind CSS v4, shadcn/ui (Button, Card, Badge), Lucide icons, React
  Router, TanStack Query and an Axios API client
- Temporary system status page at `/` that shows API status, MongoDB status, server uptime, last
  checked time and a Refresh Status button. After a failed refresh, uptime shows `—` instead of
  stale data, and the last checked time stays visible
- Client-side 404 page for unknown routes
- Root development scripts, ESLint and Prettier configuration, documentation

The backend also includes User, Incident and IncidentActivity models, password and token
utilities, request validation and rate limiters. Run `npm --prefix server test` for all
backend tests or `npm --prefix server run test:models` for offline schema tests.

See [Code0 development activities](docs/AI_USAGE.md) for the database plan and validation review.

Remaining work:

- Frontend authentication and permissions for incident operations
- Incident services, controllers and endpoints
- Dashboard pages and statistics
- Incident persistence tests
- Deployment, Docker and CI configuration

## Incident workflows

Use a bearer token for all routes under `/api/v1/incidents`. Create an incident with POST,
list with GET, and fetch details at `/:id`. Supply the detail response’s `version` when
editing details or changing `/assignee`, `/priority` or `/status` with PATCH. Refresh on
HTTP 409 before retrying a stale edit. Move assigned incidents from reported to investigating
to monitoring. POST to `/:id/resolve` with resolutionNotes or `/:id/reopen` with reason and
the current version. Read the timeline at `/:id/activities` and add a message at `/:id/comments`.

All registered engineers share one team and can read all incidents. Restrict registration
before using this deployment for private operational data.

Incident changes and timeline entries commit together. A standalone MongoDB server supports
health and authentication checks but cannot run these transactions. With `mongod` on PATH,
run `node --test server/checks/incidents.mongo.js` to exercise rollback, concurrent writes
and the full workflow on a disposable local replica set. The check cleans up its own data.

### Browsing changing incident lists

Use `GET /api/v1/incidents?page=1&limit=10` for numbered pages and total counts.
New reports can shift the offsets between requests. For sequential browsing, start with
`GET /api/v1/incidents?cursor=start&limit=10`. Send the returned `data.pagination.nextCursor`
as the next `cursor` until it is null. Omit `page` and keep filters and sorting unchanged.
Cursor responses include `limit`, `hasNextPage` and `nextCursor`. Restart when changing filters.
The default creation-time order avoids repeats from newer reports. Editing a sort field
such as priority can still move records across the cursor.
