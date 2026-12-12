# Architecture

## Request path

Browser / CLI -> Node HTTP server -> validation and session lookup -> project
authorization -> synchronous service operation -> SQLite -> JSON response.

The frontend is served from the same process and origin as the API. No CORS configuration,
CDN assets, remote fonts or external JavaScript are required.

## Boundaries

- `app.js`: explicit route dispatch, content-type/body parsing, response headers, request IDs,
  rate limits, origin checks and uniform error handling.
- `auth.js`: password derivation, constant-time key comparison, random session tokens,
  SHA-256 token digests and expiry enforcement.
- `projects.js`: project membership checks, ownership restrictions and member management.
- `tasks.js`: project-scoped task CRUD, comments, list queries and aggregated totals.
- `db.js`: initial schema, foreign keys, indexes, transactions and activity insertion.
- `errors.js`: common field validators and status-bearing exceptions.
- `server.js`: environment-driven listener, signal handling and connection draining.

## Data model

- users 1 -> many sessions.
- users many <-> many projects via members.
- projects have one owner, who also has a membership row.
- projects 1 -> many tasks.
- tasks have one creator, optional assignee and zero or more comments.
- projects 1 -> many activity entries.
- project deletion cascades membership, tasks, comments and activity.
- user deletion and ownership transfer have no application routes.

Passwords are salted scrypt-derived keys. The database stores a digest of the session
token, not the raw cookie value. Local database access still grants privileged access
to application data; secure the host, volume and backups.

## Consistency

A service operation and its activity entry use a single transaction. Membership removal
and task unassignment also share a transaction. Registration rechecks uniqueness after
asynchronous password hashing to avoid the concurrent-registration gap.
Task writes validate the assignee against the project's membership.

Read queries use prepared statements for supplied values. Where SQL contains dynamic
column names, those names come only from fixed internal allowlists.
Frontend data inserted into HTML markup is escaped; user text is not executed as HTML.

## Persistence and scaling

SQLite uses foreign keys and WAL mode with a five-second busy timeout. Schema setup
is idempotent for this initial schema. user_version is set to 1, but this is not a
schema migration framework: future schema changes require explicit migration work.

Synchronous SQLite calls run on the event loop. This is suitable as a small deployment
foundation, not a claim of large concurrent capacity. There are no load-test results.
For growth, consider measured database/service bottlenecks, a managed database,
real migrations, a shared session/rate-limit store and separate workers as needed.

The in-process rate limiter is intentionally simple: 120 API requests per peer IP
per minute and 15 registration/login attempts per peer IP per 15 minutes.
Do not trust arbitrary forwarded headers. A trusted edge gateway is the appropriate
place to enforce real client-IP limits behind a proxy.
