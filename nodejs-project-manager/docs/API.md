# REST API reference

Base URL for local development: `http://localhost:3000`.

All request bodies below are JSON objects with `Content-Type: application/json`.
The body limit is 64 KiB. Unknown body fields are rejected.
Protected routes use the `sid` session cookie returned by registration/login.
The browser sends it automatically. CLI clients can use a cookie jar.

Errors return `{"error":"message","requestId":"uuid"}`.
A successful DELETE or logout returns HTTP 204 with no response body.
Unauthenticated API requests return 401. Inaccessible projects return 404.
Owner-only operations by a project member return 403.

## Endpoint inventory

| Method | Route | Access / result |
|---|---|---|
| GET | /health | Public; database connectivity check |
| POST | /api/auth/register | Public; create account and session; 201 |
| POST | /api/auth/login | Public; create session; 200 |
| GET | /api/auth/me | Signed in; current user |
| POST | /api/auth/logout | Signed in; revoke current session; 204 |
| GET | /api/dashboard | Signed in; visible-task totals |
| GET | /api/projects | Signed in; member-visible project array |
| POST | /api/projects | Signed in; create owned project; 201 |
| GET | /api/projects/:id | Project member |
| PATCH | /api/projects/:id | Project owner |
| DELETE | /api/projects/:id | Project owner; cascade data deletion; 204 |
| GET | /api/projects/:id/members | Project member; member array |
| POST | /api/projects/:id/members | Project owner; add registered user; 201 |
| DELETE | /api/projects/:id/members/:userId | Project owner; remove member; 204 |
| GET | /api/projects/:id/activity | Project member; latest 100 events |
| GET | /api/tasks | Signed in; paginated visible tasks |
| POST | /api/tasks | Member of supplied project; create task; 201 |
| GET | /api/tasks/:id | Task's project member |
| PATCH | /api/tasks/:id | Task's project member |
| DELETE | /api/tasks/:id | Task's project member; 204 |
| GET | /api/tasks/:id/comments | Task's project member; latest 100 comments, oldest first |
| POST | /api/tasks/:id/comments | Task's project member; create comment; 201 |

22 method/route combinations, excluding static assets.

## Registration and login

Register fields:
- `name`: required trimmed string, 1–100 characters.
- `email`: required email-like string, normalized to lowercase; unique.
- `password`: required string, 12–128 characters; not trimmed.

Login accepts email and password only. Both responses contain `user` with id, name,
email, plus a Set-Cookie header. Password material is never returned.

Registration is open. A syntactically valid email is not proof of ownership.
There are no preconfigured credentials.

For a CLI workflow, use your own values; do not store passwords in shell history
on a shared machine. In these commands, fill environment variables from a secure
interactive prompt or your approved local secret-management workflow:

```sh
curl -i -c cookies.txt -H "Content-Type: application/json" \
  -d "$REGISTER_JSON" http://localhost:3000/api/auth/register

curl -b cookies.txt -H "Content-Type: application/json" \
  -d "$PROJECT_JSON" http://localhost:3000/api/projects
```

REGISTER_JSON is your JSON object containing name, email and password.
PROJECT_JSON contains name and optionally description. These are command-input
variables, not values preconfigured in the application. Protect/delete cookies.txt.

## Projects

Create: `name` (required, 1–120 characters), `description` (optional, 0–4000).
Update accepts either or both fields and rejects an empty object.

Project responses include id, name, description, owner_id and created_at.
List responses also include task_count and completed_count.

Add member: `email` of an already registered user. Returns the member array.
Duplicate membership returns 409. Removing the owner returns 400.
Removing another member clears assignments in that project.

Project deletion removes tasks, comments, membership and activity.
There is no restore endpoint.

## Tasks

Create fields:

| Field | Type | Rules |
|---|---|---|
| project_id | positive integer | Required; caller must be a member |
| title | string | Required; 1–200 trimmed characters |
| description | string | Optional; 0–10000 trimmed characters |
| status | string | todo, in_progress or done; defaults todo |
| priority | string | low, medium or high; defaults medium |
| due_date | YYYY-MM-DD string or null | Real calendar date; optional |
| assignee_id | positive integer or null | Must refer to project member |
| completed | boolean | Compatibility input mapped to status |

PATCH accepts the same fields except project_id, which cannot change.
At least one field is required.
If status and completed are both supplied, they must agree.
`completed:true` sets done. `completed:false` changes done to todo and leaves
in_progress or todo unchanged. Responses derive completed from status.

A task response includes id, project_id, project_name, title, description, status,
completed, priority, due_date, assignee_id, assignee_name, created_by, created_at,
updated_at.

List query parameters:
- project_id: only that member-visible project.
- assignee_id: filter by assigned user.
- status: todo, in_progress or done.
- priority: low, medium or high.
- q: case-insensitive literal substring in title or description, up to 200 characters.
- page: positive integer, default 1, maximum 1000000.
- limit: positive integer, default 50, maximum 100.

Response: `items` (task array), `total` (matched tasks before pagination), `page`, `limit`.
Newest IDs appear first. Unknown query parameters return 400.

## Comments and activity

Create comment: `body`, required trimmed string, 1–4000 characters.
Comments contain id, task_id, user_id, author, body, created_at.
Comments cannot currently be edited or deleted individually.

Activity contains id, project_id, user_id, actor, action, entity_id, created_at.
Action values: project.created, project.updated, member.added, member.removed,
task.created, task.updated, task.deleted, comment.created.
Activity is a project timeline, not an immutable compliance log.
Deletion of a project deletes its timeline. No before/after snapshots are kept.

## Dashboard

Response fields: total, todo, in_progress, done, overdue, projects.
Counts cover only member-visible projects, regardless of browser filters.
Overdue excludes done tasks and compares due_date with the current UTC date.

## Browser security and errors

No cross-origin API access is enabled. Non-read browser requests with a mismatched
Origin or cross-site fetch metadata are rejected. CLI clients can omit Origin.
Session cookies are HttpOnly and SameSite=Strict, and are Secure in production.

Common statuses:
- 400: invalid body, unsupported field, bad date, conflicting state or bad query.
- 401: missing, revoked or expired session, or invalid login.
- 403: prohibited origin or non-owner operation.
- 404: absent/inaccessible resource or route.
- 409: duplicate email or membership.
- 413: JSON body too large.
- 415: unsupported body content type.
- 429: rate limit.
- 500: unexpected failure; see requestId in server logs.
