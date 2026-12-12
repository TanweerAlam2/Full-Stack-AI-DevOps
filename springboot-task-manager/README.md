# Spring Boot task manager

Assumption: a separate Java task-management starter related to your earlier task app,
not a feature-complete migration of nodejs-project-manager.zip.

## Included
- Java 21 / Spring Boot 4.0.10 / Maven project
- Browser interface with create, edit, delete, status filtering and pagination
- REST API with validation, missing-task responses and pagination limits
- H2 file database: local data survives restart
- Four integration test methods, Dockerfile and Docker Compose
- Empty initial database. No mock records or predefined accounts.

## Run on Windows PowerShell
Install JDK 21 and Apache Maven 3.6.3+ and add their bin directories to PATH.
Extract the ZIP, then:
```powershell
cd springboot-task-manager
java -version
mvn.cmd -version
mvn.cmd clean verify
mvn.cmd spring-boot:run
```
Visit http://localhost:8081
There is no login screen, user ID or password in this starter.
No Maven wrapper or compiled JAR is bundled; the first build downloads dependencies.

## Docker alternative
Docker Desktop must be running:
```powershell
docker compose up --build -d
docker compose logs -f app
```
Visit http://localhost:8081
Use only one method at a time. Docker build runs tests.
Stop with `docker compose down`. Do NOT add `-v` unless deleting the database is intended.

If host port 8081 is occupied, change the Compose ports entry to
`127.0.0.1:8082:8081`, recreate the container and visit http://localhost:8082.
For Maven instead:
```powershell
$env:PORT="8082"
mvn.cmd spring-boot:run
```
Direct Maven runs and Docker use separate database storage.

## API
GET /api/tasks?page=0&size=20&status=TODO
GET /api/tasks/{id}
POST /api/tasks (201 + Location)
PUT /api/tasks/{id} (full replacement)
DELETE /api/tasks/{id} (204)

POST/PUT JSON:
```json
{"title":"Review release","description":"","status":"TODO","dueDate":null}
```
Statuses: TODO, IN_PROGRESS, DONE. Title required, max 200 chars.
Description optional, max 4000 chars. Status required; dueDate optional ISO yyyy-MM-dd.
Page is zero-based; size 1-100. List returns content, totalElements, totalPages, page, size.
No partial PATCH route. Invalid input returns 400; missing task returns 404.

PowerShell example (creates a real task only when you execute it):
```powershell
$body = @{ title="Review release"; description=""; status="TODO"; dueDate=$null } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:8081/api/tasks -ContentType "application/json" -Body $body
Invoke-RestMethod -Uri http://localhost:8081/api/tasks
```

## Scope and security
Local development foundation only. No authentication, project memberships, comments,
roles or activity audit. The previous app's accounts and database are not imported.
All local users with access can modify tasks. The server binds to loopback by default;
Compose publishes only to loopback. Do not expose publicly without authentication,
authorization, TLS, request limits, backups, managed migrations and security review.
No wildcard CORS configured. UI and API are served by the same application.
H2 console is disabled. Schema update is convenient for development, not a migration strategy.

## Verification in this delivery
ZIP integrity, non-empty files, Maven XML, route declarations, Compose port consistency,
and browser JavaScript syntax were checked. Maven is unavailable in the generation environment,
so Java compilation, dependency resolution, integration tests, browser interactions and Docker
startup have NOT been executed here. Run `mvn.cmd clean verify` before use.

## Framework references
Official Spring documentation consulted for framework requirements and JPA:
- https://docs.spring.io/spring-boot/4.0/appendix/dependency-versions/coordinates.html
- https://docs.spring.io/spring-boot/system-requirements.html
- https://spring.io/guides/gs/accessing-data-jpa/
Version is pinned for reproducible setup; not a claim that it is the newest release.
