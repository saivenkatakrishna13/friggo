# Code0 development activities

## 1. Planning the database models

I asked CodeZero in VS Code to inspect the backend and plan the user, incident and activity
models. Its plan covered references, indexes, password protection, optimistic concurrency
and offline tests. I used the plan as a checklist. Freebuff implemented the models.

The implementation was checked against the plan, including the User references, password
serialization and incident indexes. All 46 original model tests passed offline. These tests
check schema behavior and index declarations. Database-enforced uniqueness and concurrent
writes still need integration tests.

## 2. Debugging incident resolution validation

I asked CodeZero to review User.js and Incident.js without editing files. It flagged a
difference between synchronous and asynchronous validation and suggested conditional
required fields.

An independent offline check reproduced the problem. An incident marked resolved without
notes, a resolution date or a resolver passed `validateSync()`. The same document failed
`validate()` on all three fields.

Codex moved the rules from a pre-validation hook to schema validators and added three
regression tests covering incomplete resolutions, date ordering and reopening incidents.
All 49 model tests passed after the change. The complete backend suite passed 100 tests.

For status changes, the service should load the full incident, update it and call `save()`.
Query validators alone cannot check every field involved in a transition.
