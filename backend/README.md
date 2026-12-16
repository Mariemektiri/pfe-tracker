# PFE Tracker API

Spring Boot 4.1 API that will replace the backend of the Next.js application, module by module. The plan is in [docs/MIGRATION.md](../docs/MIGRATION.md).

**Today:** the database layer and the DTOs are ready. There is no API route yet, only a health check.

## Run it

You need JDK 17 or later and Docker. In this folder:

```bash
docker compose up -d      # PostgreSQL 18 on port 5433
./mvnw spring-boot:run    # API on port 8090, creates the tables
```

On Windows PowerShell, use `.\mvnw.cmd` instead of `./mvnw`. Then open http://localhost:8090/actuator/health: the answer contains `"status":"UP"`. Any other address answers 401.

Stop the database with `docker compose down`. Add `-v` to erase its data too.

Run the tests with `./mvnw test`. They start their own temporary PostgreSQL in Docker.

| Variable | Default (docker-compose) |
|---|---|
| `DATABASE_JDBC_URL` | `jdbc:postgresql://localhost:5433/pfe_tracker` |
| `DATABASE_USERNAME`, `DATABASE_PASSWORD` | `postgres` |
| `PORT` | `8090` |

> Never point it at a database that already has the tables: Spring refuses to start. The correct way to do it is in [section 8 of the migration plan](../docs/MIGRATION.md#8-existing-data).

## The layers

A request goes through three layers. Each one only knows the next.

```text
HTTP request
   ▼
Controller    speaks HTTP     reads the request, checks its format, chooses the status code
   ▼  request DTO
Service       knows the rules decides what must happen, inside one transaction
   ▼  entity
Repository    speaks SQL      reads and writes rows, always filtered by owner
   ▼
PostgreSQL
```

| Layer | Its job | What it must not do |
|---|---|---|
| **Controller** (phase 3) | Receive a request DTO, validate it with `@Valid`, take the user id from the token, call one service method, return a response DTO | Contain a business rule or call a repository |
| **Service** (phase 3) | Apply the rules, open the transaction (`@Transactional`), turn entities into response DTOs | Know about HTTP: no status code, no header |
| **Repository** (ready) | Run one query per method | Decide anything |

**Example**: moving an application to "applied", `PATCH /api/applications/{id}` with `{"status":"APPLIED"}`.

1. The **controller** checks that `APPLIED` is a valid status and reads the user id in the token.
2. The **service** loads the application with `findByIdAndUserId`. Nothing found: 404. Otherwise it fills in today's date, proposes a follow-up 7 days later and adds a line to the history. All of it is saved, or none of it.
3. The **repository** runs the SQL.

**Why separate them?** The same rule can then be used by a route, a background job or the demo without being copied, and each part can be tested alone.

### The objects between the layers

| Folder | Role |
|---|---|
| `entity` | One class per table. Hibernate turns rows into objects and back |
| `dto/request` | What the API accepts. Cleans and validates, with the same rules as the forms |
| `dto/response` | What the API returns |
| `dto/validation` | Rules that Java does not provide: web links, days, dates |
| `config` | Security and JSON format |

**Why not return entities directly?** `User` contains the password hash: with DTOs, a field is only published if someone writes it down. The database and the JSON can also change separately. And in the other direction, a request DTO has no `userId` field, so nobody can give themselves another person's data.

## Choices worth knowing

- **Repositories extend `Repository`, not `JpaRepository`.** The latter adds `findById(id)` and `findAll()`, which ignore the owner. Here they do not exist, so they cannot be used by mistake.
- **Hibernate never changes the tables** (`ddl-auto: validate`). Only the Flyway files in `src/main/resources/db/migration` do. Never edit one that has already run: add a new file.
- **Ids and `updatedAt` are created in Java**, because Prisma did it in its own code and not in the database.
- **A `PATCH` distinguishes three cases**: absent field (`null`), erased field (`Optional.empty()`) and new value (`Optional.of(...)`).
- **Call `touch()` in every update service**: the current API changes `updatedAt` even when nothing else changes.
