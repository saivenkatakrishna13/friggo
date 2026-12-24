# AI development activities

## Code0 (CodeZero) — planning and review

### 1. Planning the database models

I asked CodeZero in VS Code to inspect the backend and plan the user, incident and activity
models. Its plan covered references, indexes, password protection, optimistic concurrency
and offline tests. I used the plan as a checklist. Freebuff implemented the models.

The implementation was checked against the plan, including the User references, password
serialization and incident indexes. All 46 original model tests passed offline. These tests
check schema behavior and index declarations. Later local MongoDB checks covered duplicate registration and concurrent incident writes.

### 2. Debugging incident resolution validation

I asked CodeZero to review User.js and Incident.js without editing files. It flagged a
difference between synchronous and asynchronous validation and suggested conditional
required fields.

An independent offline check reproduced the problem. An incident marked resolved without
notes, a resolution date or a resolver passed `validateSync()`. The same document failed
`validate()` on all three fields.

Codex moved the rules from a pre-validation hook to schema validators and added three
regression tests covering incomplete resolutions, date ordering and reopening incidents.
All 49 model tests passed after the change. The complete backend suite passed 100 tests.

For status changes, the service must load the full incident, update it and call `save()`.
Query validators alone cannot check every field involved in a transition.

### 3. Reviewing incident pagination and dashboard consistency

I asked CodeZero for a read-only review of the Phase 4B services and tests. It flagged
offset drift after inserts, separate reads for dashboard totals and recent incidents,
and a test that returned zero records on page three of 23 results at ten per page.

Codex checked the implementation, found another inconsistent fixture, and corrected both
tests. The dashboard now reads recent incidents and totals from the same aggregation.
The API also supports optional cursor pagination while retaining numbered pages for direct
navigation. Offset pages can still shift when data changes.

CodeZero performed a read-only review. Codex verified the changes with 287 isolated tests and three
local MongoDB checks, including inserting an incident between cursor requests, paging
through equal priorities, and checking dashboard results after resolution and reopening.

## Freebuff — implementation and testing

### 1. Database models and tests

Freebuff implemented the User, Incident and IncidentActivity models, shared constants
and offline tests in [models.test.js](../server/tests/models.test.js). The tests cover
relationships, index declarations and password hash protection. The resolution bug
described in the Code0 review showed why both validation paths needed coverage.

### 2. Registration and sign-in

Freebuff implemented password hashing, access tokens, request validation and rate limits.
It connected these utilities to the [authentication service](../server/src/services/auth.service.js)
and added tests for invalid credentials, permissions and repeated login attempts.

### 3. Incident search and dashboard

Freebuff added filtering and pagination to the incident list and built the
[dashboard service](../server/src/services/dashboard.service.js) for incident totals
and recent reports. It added API tests for both features. The Code0 review above
explains how the initial implementation changed after testing concurrent updates.

### 4. Incident workflow and interface

Freebuff built the action dialogs and activity timeline on the
[incident detail page](../client/src/pages/IncidentDetailPage.jsx). It checked different
roles against a mock API. For example, an engineer viewing another user's unassigned
incident could claim it but could not edit, resolve or reopen it.

Freebuff also improved keyboard focus, mobile inputs and lighting in the landing page's
3D scene. It captured the [screenshots](screenshots/) using fictional data.

### 5. Browser and deployment checks

Freebuff used Chromium to check sign-in redirects, incident workflows and the live
database status. Its [production verification report](PRODUCTION_VERIFICATION.md)
records the results, including a registration that succeeded after the browser timed out.

## Codex — independent verification and release

Codex reviewed the implementation, corrected defects, reran tests, configured deployment
and prepared the submission documentation.
