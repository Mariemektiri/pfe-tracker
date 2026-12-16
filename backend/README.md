# PFE Tracker API

Spring Boot 4.1 API that will replace the backend of the Next.js application, module by module. The plan is in [docs/MIGRATION.md](../docs/MIGRATION.md).

**Today:** login, applications, status history, interviews, statistics and CV versions work through the API. The frontend does not use it yet.

## Run it

You need JDK 17 or later and Docker. In this folder:

```bash
docker compose up -d      # PostgreSQL 18 on port 5433
./mvnw spring-boot:run -Dspring-boot.run.profiles=local    # API on port 8090, creates the tables
```

On Windows PowerShell, use `.\mvnw.cmd` instead of `./mvnw`, and put quotes around `"-Dspring-boot.run.profiles=local"`. Then open http://localhost:8090/actuator/health: the answer contains `"status":"UP"`. Other addresses answer 401 until you log in.

The `local` profile only provides a development `AUTH_SECRET`. Without it or a real secret, the application refuses to start.

Stop the database with `docker compose down`. Add `-v` to erase its data too.

Run the tests with `./mvnw test`. They start their own temporary PostgreSQL in Docker. The rules alone, without Docker: `./mvnw test -Dtest="*ServiceTest,UserTimeTest"`.

| Variable | Default (docker-compose) |
|---|---|
| `DATABASE_JDBC_URL` | `jdbc:postgresql://localhost:5433/pfe_tracker` |
| `DATABASE_USERNAME`, `DATABASE_PASSWORD` | `postgres` |
| `PORT` | `8090` |
| `AUTH_SECRET` | None: required, 32 characters or more. Same value as Next.js |
| `APP_URL` | `http://localhost:3000`. The only address allowed by CORS |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Empty: no Google login |
| `PROXY_SECRET` | Empty: the visitor's address sent by Next.js is ignored |

> Never point it at a database that already has the tables: Spring refuses to start. The correct way to do it is in [section 8 of the migration plan](../docs/MIGRATION.md#8-existing-data).

## Login

| Route | Answer |
|---|---|
| `POST /api/auth/register` `{name, email, password}` | 201 and the cookies. 409 if the address is taken |
| `POST /api/auth/login` `{email, password}` | 200 and the cookies. 401, or 429 after too many attempts |
| `GET /api/auth/signin/google?callbackUrl=/dashboard` | Redirects to Google, which comes back to `/api/auth/callback/google` |
| `POST /api/auth/refresh` | 200 and new cookies, or 401 |
| `POST /api/auth/logout` | 204. Signs out every device |

The session is two JWTs in `HttpOnly` cookies: an **access token** (15 minutes) that opens the API, and a **refresh token** (7 days) that only obtains new ones. They never appear in the JSON. How it works, and its limits: [section 6 of the migration plan](../docs/MIGRATION.md#login-and-session).

Try it, with the API running:

```bash
curl -i localhost:8090/api/auth/register -H "Content-Type: application/json" \
  -d '{"name":"Test","email":"test@example.com","password":"a long password"}'
```

The code is in `security`: `SecurityConfig` (what is public, CORS, Google), `TokenService` (signs and checks), `AuthCookies` (writes the cookies), `UserAuthenticationConverter` (compares the token with the database on each request).

## Lists and errors

Without parameters, a list is returned whole. `?page=1&size=20` returns one page, and the `X-Total-Count` header gives the total. Details: [pagination in the migration plan](../docs/MIGRATION.md#pagination-in-spring).

Errors always look like `{"error":{"code":"NOT_FOUND","message":"Élément introuvable."}}`:

| Status | Meaning |
|---|---|
| 400 | Invalid field, parameter or JSON |
| 401 | Not signed in |
| 403 | Signed in, but the role does not allow it. No route needs it yet |
| 404 | Unknown object, **or one that belongs to someone else** |
| 405 | Wrong method. No body, as in the Next.js API |
| 500 | Unexpected error. The details are in the log only |

`ApiErrors` builds them all, and `ErrorPageController` covers what fails before a controller is reached.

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
| **Controller** | Receive a request DTO, validate it with `@Valid`, take the user id from the token, call one service method, return a response DTO | Contain a business rule or call a repository |
| **Service** | Apply the rules, open the transaction (`@Transactional`), turn entities into response DTOs | Know about HTTP: no status code, no header |
| **Repository** | Run one query per method | Decide anything |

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
| `security` | Login, tokens, cookies, rate limits |
| `config` | Settings and JSON format |

**Why not return entities directly?** `User` contains the password hash: with DTOs, a field is only published if someone writes it down. The database and the JSON can also change separately. And in the other direction, a request DTO has no `userId` field, so nobody can give themselves another person's data.

## Choices worth knowing

- **Repositories extend `Repository`, not `JpaRepository`.** The latter adds `findById(id)` and `findAll()`, which ignore the owner. Here they do not exist, so they cannot be used by mistake.
- **Hibernate never changes the tables** (`ddl-auto: validate`). Only the Flyway files in `src/main/resources/db/migration` do. Never edit one that has already run: add a new file.
- **Ids and `updatedAt` are created in Java**, because Prisma did it in its own code and not in the database.
- **A `PATCH` distinguishes three cases**: absent field (`null`), erased field (`Optional.empty()`) and new value (`Optional.of(...)`).
- **Ownership is checked in every service.** Each method takes the `userId` of the token and loads the object with it: someone else's object gives 404. When you add a route with an id, `OwnershipTest` fails until you add it to its list.
- **Call `touch()` in every update service**: the current API changes `updatedAt` even when nothing else changes.
