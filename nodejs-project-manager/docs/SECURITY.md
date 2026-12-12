# Security and operating checklist

This code includes baseline controls but has not undergone a production security audit.

## Implemented controls

- Salted scrypt password derivation and timingSafeEqual comparison.
- Random 256-bit session tokens; only SHA-256 digests stored in SQLite.
- Server-side expiry, logout revocation and HTTP-only SameSite=Strict session cookies.
- Secure cookie attribute and HSTS when NODE_ENV=production.
- Project membership checks on project/task/comment/activity access.
- Owner-only project settings, deletion and member management.
- Prepared statements, field allowlists, calendar-date checks and JSON body-size limits.
- Same-origin browser write checks; no CORS relaxation.
- CSP disallows inline script/style, framing, object embeds and external asset loads.
- HTML escaping in the browser UI.
- Basic process-local API/auth request limits.
- Request logs avoid bodies, query strings, passwords and cookie values.

## Required before exposing a deployment

1. Review the application and deployment with your security team.
2. Use HTTPS via a trusted reverse proxy; configure APP_ORIGIN exactly.
3. Restrict direct backend access. Local Docker Compose is bound to 127.0.0.1.
4. Do not publish the development configuration directly to the internet.
5. Decide how to restrict registration and verify identity. Email ownership is not checked.
   This build has no SSO, MFA, password reset, email verification or admin provisioning.
6. Configure trusted-edge rate limiting. All clients behind a reverse proxy otherwise
   share the peer-IP limiter. Limit state is per process and resets after restart.
7. Monitor errors, authentication abuse, disk use and service availability.
8. Protect database files/backups with OS permissions and approved at-rest encryption.
9. Define retention, restore, incident response and access-review procedures.
10. Pin an approved container digest and patch runtime/base images using your own process.
11. Perform browser, accessibility, load and penetration testing in the target environment.
12. If password reset/account recovery is required, implement a reviewed workflow; do not
    edit password hashes manually or use shared fallback accounts.

## Known policy choices and limits

- Any project member can update or delete any task in that project.
- Members can see the names and emails of other project members.
- An owner can add an existing account without an invitation/acceptance step.
- Task descriptions/comments are plain text. Attachments and embedded HTML are unsupported.
- There are no per-task privacy settings or global administrator privileges.
- No account-delete endpoint, no ownership transfer and no session-management screen.
- Rate limiting uses simple fixed windows and is not a distributed abuse-defense system.
- Session expiry is absolute; it does not slide with activity.
- Activity is not immutable; project deletion removes it. It is not a compliance audit trail.
- Sessions and task data share the same database. Treat backups as sensitive.
- Dates are day-level UTC values; this is not a timezone-aware scheduling system.
- No automated data backup, restore job or monitoring agent is shipped.
- Unexpected errors expose only a generic response; inspect the associated request ID
  in protected server logs.

## Backup and restore

For this starter, use a maintenance window:
1. Stop the application gracefully, so no writes are in progress.
2. Back up the entire data directory, including any SQLite sidecar files present.
3. Store the copy securely; verify a restore into a separate stopped test instance.
4. Keep only one writable instance on a restored data directory.

For Docker, stop the service and back up its named volume using your approved
volume-backup process. Do not assume a casual copy of a live WAL-mode .sqlite file
is consistent. Implement an online SQLite backup workflow if downtime is unacceptable.
Restoring a database also restores its unexpired sessions; plan session invalidation
as part of incident recovery.

## Platform references

- https://nodejs.org/api/crypto.html
- https://nodejs.org/api/sqlite.html
