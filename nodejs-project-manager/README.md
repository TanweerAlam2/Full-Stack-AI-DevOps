# TaskForge — Node.js project manager

A larger, runnable successor to the task API supplied earlier in this conversation.
The assumed use case is a multi-user project and task management application.

This is an independent application, not a patch over the original ZIP. It retains the
health route and task CRUD route names, but introduces authentication, projects and
pagination. See **Changes from the original API** before replacing an existing client.

## Included

- Browser UI: register/sign in, workspace totals, project navigation, searchable tasks,
  status/priority filters, pagination, task editor, discussion and project settings.
- Account registration and login, password hashing, expiring server-side sessions,
  logout and HTTP-only cookies.
- Projects with owner/member permissions; add and remove already-registered users.
- Task CRUD, assignment, descriptions, priorities, due dates and completion status.
- Comments and project activity recorded from actual writes.
- Persistent SQLite database, prepared statements, foreign keys and transactional writes.
- Request validation, JSON body-size limit, same-origin write checks, security headers,
  in-process rate limits, structured request logs and graceful shutdown.
- Modular source, automated integration tests, API documentation and container configuration.

No external runtime packages, external services, seeded users, example tasks, credentials,
or paid API keys are required. A fresh database is empty.

## Requirements

Node.js 22.16 or newer. The included version hint and container use the Node.js 24 line.
The application was actually tested here on Node.js 22.16.0.
The built-in SQLite API can emit an experimental-feature warning on that version.
Docker is optional.

## Start locally

Extract the ZIP, open a terminal in the `nodejs-project-manager` directory, then:

```sh
npm start
```

Open `http://localhost:3000`. Choose **Create account**, register with a password of
12–128 characters, create a project with the sidebar + button, then add tasks.

There are no dependencies to install. Running `npm install` is optional.

```sh
npm run dev     # restart when backend source changes
npm run check   # syntax-check all shipped JavaScript files
npm test        # automated API and database tests
```

Source assets are loaded into memory at startup. If editing the frontend while using
`npm run dev`, restart the process after changing HTML/CSS/JS assets.

## Configuration

Defaults work without a configuration file. To customize:

1. Copy `.env.example` to `.env`.
2. Edit values.
3. Start with `node --env-file=.env src/server.js`.

| Variable | Default | Purpose |
|---|---|---|
| PORT | 3000 | HTTP listening port |
| HOST | 0.0.0.0 | Listening interface; use 127.0.0.1 for local-only access |
| DB_PATH | ./data/app.sqlite | SQLite file; parent folder is created |
| NODE_ENV | development behavior when unset | Set production for Secure cookies and HSTS |
| APP_ORIGIN | Inferred from scheme and Host | Exact external origin, no trailing slash |
| SESSION_TTL_HOURS | 24 | Session lifetime; integer 1–720 |

Sessions persist in SQLite across restarts. Database files live outside the source
tree when you set DB_PATH to another location. Do not commit `.env` or `data/`.

## Team workflow

1. Each person registers an account. Registration does not verify email ownership.
2. A project owner opens **Project settings** and adds the person's registered email.
3. Members can view and edit all tasks in that project, assign project members,
   delete tasks and add comments.
4. Only the project owner can rename/delete the project or manage membership.
5. Removing a member revokes project access and clears their task assignments.
6. The owner cannot be removed; ownership transfer is not implemented.

All my projects and the workspace totals include only projects the signed-in user
belongs to. Selecting one project narrows the task list, not the workspace totals.
Overdue means an unfinished task whose date is before today's UTC date.

## Docker

```sh
docker compose up --build -d
docker compose logs -f
docker compose down
```

Open `http://localhost:3000`. Compose uses development cookie settings for local HTTP
and binds the published port only to loopback. Its named volume persists the database.

Or use commands similar to the earlier Docker example:

```sh
docker build -t nodejs-project-manager .
docker run -d --name project-manager -p 127.0.0.1:3000:3000 -e NODE_ENV=development -v taskforge-data:/app/data nodejs-project-manager
```

The Dockerfile itself defaults to production. For a real deployment, terminate HTTPS
at a trusted reverse proxy, set NODE_ENV=production and APP_ORIGIN to the public HTTPS
origin, and leave the application port unexposed to the public internet.
Production cookies will not work over ordinary remote HTTP.

The container build and Compose commands have not been executed in this environment.

## Changes from the original API

| Area | Original ZIP | This application |
|---|---|---|
| Server | Express dependency | Built-in Node.js HTTP server; no runtime dependencies |
| Storage | Process memory; two seeded tasks | SQLite; empty database on first run |
| Accounts | None | Registration/login required for /api routes except register/login |
| Project scope | None | Each new task requires project_id |
| GET /api/tasks | Array | Object containing items, total, page, limit |
| Task completion | completed boolean | status plus derived completed; boolean writes still accepted |
| IDs | Numeric task IDs | Numeric project, task, user and comment IDs |
| Error format | error string | error string plus requestId |

Routes retained: `GET /health`, `GET /api/tasks`, `GET /api/tasks/:id`,
`POST /api/tasks`, `PATCH /api/tasks/:id`, `DELETE /api/tasks/:id`.

The original tasks were memory-only. This project does not invent or migrate historical
records. Existing clients must log in, create a project, send project_id on task creation,
and read the items property from task-list responses.

## Structure

```text
src/
  server.js       Process startup and shutdown
  app.js          HTTP routing, headers, limits and errors
  auth.js         Passwords, sessions and rate limiter
  db.js           Schema and transaction helpers
  projects.js     Project/member access and services
  tasks.js        Task/comment services and dashboard queries
  errors.js       HTTP errors and shared validation
public/
  index.html      Browser workspace
  styles.css      Responsive styles
  app.js          UI state and API calls
test/
  api.test.js     Automated tests using real HTTP and SQLite
scripts/
  check.js        Syntax checks
docs/
  API.md          Endpoint and request reference
  ARCHITECTURE.md Boundaries and data model
  SECURITY.md     Security assumptions and deployment checklist
  TEST_REPORT.md Checks executed and limitations
```

## Scope and limits

This is a functional development foundation, not an enterprise-ready or security-audited
service. It does not include SSO, MFA, email verification, password reset, file uploads,
notifications, background jobs, a global administrator, account deletion, ownership transfer,
formal schema-upgrade migrations or high-availability infrastructure.

SQLite calls are synchronous. Rate limits are process-local and use the direct peer IP;
behind a proxy, users may share a limit. Do not scale this build to multiple replicas
without redesigning those parts. Backups, HTTPS, monitoring, access review and an
organization-specific security assessment are required before handling sensitive data.

See `docs/SECURITY.md` for deployment and backup cautions.

## References

Implementation uses the official Node.js documentation for built-in SQLite and crypto:
- https://nodejs.org/api/sqlite.html
- https://nodejs.org/api/crypto.html

These references document platform APIs, not a certification of this application.
