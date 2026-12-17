# PFE Tracker API

Spring Boot 4.1 API of PFE Tracker. It holds all the rules, the security and the access to the database. The Next.js site at the root of the repository only displays pages and passes requests on to it.

It replaced a backend written in Next.js: [docs/MIGRATION.md](../docs/MIGRATION.md) tells how and why. It is not hosted yet: see [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md).

## Run it

You need JDK 17 or later and Docker. In this folder:

```bash
docker compose up -d      # PostgreSQL 18 on port 5433, and a fake mailbox on http://localhost:8025
./mvnw spring-boot:run -Dspring-boot.run.profiles=local    # API on port 8090, creates the tables
```

On Windows PowerShell, use `.\mvnw.cmd` instead of `./mvnw`, and put quotes around `"-Dspring-boot.run.profiles=local"`. Then open http://localhost:8090/actuator/health: the answer contains `"status":"UP"`. Other addresses answer 401 until you log in.

The `local` profile provides a development `AUTH_SECRET` and sends the e-mails to the fake mailbox. Without this profile or a real secret, the application refuses to start.

Stop the database with `docker compose down`. Add `-v` to erase its data too.

To run the same image as the server, see [Docker image](#docker-image).

Run the tests with `./mvnw test`. They start their own temporary PostgreSQL in Docker. The rules alone, without Docker: `./mvnw test -Dtest="*ServiceTest,UserTimeTest,CvQuotesTest"`.

| Variable | Default (docker-compose) |
|---|---|
| `DATABASE_JDBC_URL` | `jdbc:postgresql://localhost:5433/pfe_tracker` |
| `DATABASE_USERNAME`, `DATABASE_PASSWORD` | `postgres` |
| `PORT` | `8090` |
| `AUTH_SECRET` | None: required, 32 characters or more. Signs the sessions and the e-mail links |
| `APP_URL` | `http://localhost:3000`. The only address allowed by CORS |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Empty: no Google login |
| `PROXY_SECRET` | Empty: the visitor's address sent by Next.js is ignored, and the attempts of all visitors are counted together. Same value as Next.js |
| `ANTHROPIC_API_KEY` | Empty: the analysis answers 503 "not configured" |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` | Empty host: no e-mail. Port `587`, user `resend`. With Resend: `smtp.resend.com` and the API key as password |
| `EMAIL_FROM` | Empty: no e-mail. Example: `PFE Tracker <rappels@example.com>` |
| `REMINDERS_CRON`, `CLEANUP_CRON` | `0 5 * * * *`: every hour, at five past. `-` turns a job off |

> Never point it at a database whose tables were created by the old version: Spring refuses to start. The correct way to do it is in [section 8 of the migration plan](../docs/MIGRATION.md#8-existing-data).

## Docker image

```bash
docker build -t pfe-tracker-api .
docker run --rm -p 8090:8090 -e AUTH_SECRET=a-long-random-value-of-32-characters \
  -e DATABASE_JDBC_URL=jdbc:postgresql://host.docker.internal:5433/pfe_tracker pfe-tracker-api
```

- **Two stages:** the first compiles with the JDK, the second keeps only the application and a smaller Java.
- **No secret inside:** `.dockerignore` lets only the source code in. Secrets are given at the start.
- **Made for 512 MB and half a processor.** The Java options are in the `Dockerfile`.
- The tests do not run during the build, because they need Docker: GitHub Actions runs them.

How to put it online: [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md).

## Login

| Route | Answer |
|---|---|
| `POST /api/auth/register` `{name, email, password}` | 201 and the cookies. 409 if the address is taken |
| `POST /api/auth/login` `{email, password}` | 200 and the cookies. 401, or 429 after too many attempts |
| `GET /api/auth/signin/google?callbackUrl=/dashboard` | Redirects to Google, which comes back to `/api/auth/callback/google` |
| `POST /api/auth/refresh` | 200 and new cookies, or 401 |
| `POST /api/auth/logout` | 204. Signs out every device |
| `GET /api/auth/providers` | Whether Google login is set up |
| `POST /api/auth/password-reset-requests` `{email}` | 204, whether or not the account exists |
| `POST /api/auth/password-resets` `{token, password}` | 204. Signs out every device. 400 if the link is no longer valid |
| `POST /api/auth/email-verifications` `{token}` | 204, or 400 |
| `POST /api/me/verification-email` | 204. Sends the confirmation again, every 5 minutes at most |

The session is two JWTs in `HttpOnly` cookies: an **access token** (15 minutes) that opens the API, and a **refresh token** (7 days) that only obtains new ones. They never appear in the JSON. How it works, and its limits: [section 6 of the migration plan](../docs/MIGRATION.md#login-and-session).

Try it, with the API running:

```bash
curl -i localhost:8090/api/auth/register -H "Content-Type: application/json" \
  -d '{"name":"Test","email":"test@example.com","password":"a long password"}'
```

The code is in `security`: `SecurityConfig` (what is public, CORS, Google), `TokenService` (signs and checks), `AuthCookies` (writes the cookies), `UserAuthenticationConverter` (compares the token with the database on each request).

## Applications, interviews and CVs

| Route | Role |
|---|---|
| `GET, POST /api/applications` | List (without the long texts) or create. Filters: `status`, `q`, `followUpDue=true`. Order: `sort` |
| `GET, PATCH, DELETE /api/applications/{id}` | Read, change, delete |
| `GET /api/applications/{id}/status-changes` | Status history |
| `GET, POST /api/applications/{id}/interviews` | Interviews of one application |
| `GET /api/interviews`, `GET, PATCH, DELETE /api/interviews/{id}` | All the interviews, or one of them |
| `GET, PUT, DELETE /api/applications/{id}/cv` | The PDF that was sent: 2 MB at most, as a form with a `pdf` part |
| `GET /api/sent-cvs` | Sent PDFs and Overleaf links, without the files |
| `GET, POST /api/cv-versions`, `GET, PATCH, DELETE /api/cv-versions/{id}` | CV versions |
| `GET /api/me/stats` | Dashboard figures |

## AI analysis

| Route | Answer |
|---|---|
| `POST /api/applications/{id}/analyses` `{cvVersionId, offerText}` | 202 and a job. The work has not been done yet |
| `GET /api/analysis-jobs/{id}` | `QUEUED`, `RUNNING`, `SUCCEEDED` (with `analysisId`) or `FAILED` (with `error`) |
| `GET /api/applications/{id}/analyses/{analysisId}` | The saved analysis |
| `GET /api/me/analysis-quota` | Attempts left, date of the next ones, and whether a key is set |

Claude can take almost three minutes, so the request only creates a job and two background threads do the work.

**Against invented experience, there are two protections.** The prompt (`resources/ai/system-prompt.txt`) forbids it and requires exact extracts of the CV as proof. Then `CvQuotes` searches for each extract in the CV, and lists those it does not find in `unknownQuotes`, so that the page can warn the user. This proves that the extracts are real, not that every sentence is true.

**The limit** is 5 analyses per user and 200 in total, per 24 hours, with Bucket4j. Think of a bucket of 5 tokens: an analysis takes one, and it is filled again every 24 hours. The token is taken before the call, and given back if the service fails. The buckets are in PostgreSQL: a restart does not reset them.

## Scheduled jobs

`ScheduledJobs` starts both, every hour:

- **Reminders:** writes to the users for whom it is now 7 a.m., about today's and late follow-ups and tomorrow's interviews. Only with a confirmed address and reminders turned on. At most one e-mail per day.
- **Cleanup:** deletes the demos older than 24 hours and the expired counters, and fails the analyses lost by a restart.

To see a reminder locally, set `REMINDERS_CRON="*/30 * * * * *"`, choose a time zone where it is now 7 a.m. for your user and fill in `emailVerified` in the database. The e-mail appears on http://localhost:8025.

## Demo and account

| Route | Answer |
|---|---|
| `GET, PATCH /api/me` | Name, address, time zone and daily reminder |
| `PUT /api/me/detected-time-zone` `{timeZone}` | 204. Kept only if the user has no time zone yet |
| `POST /api/auth/demo` `{timeZone}` (optional) | 201 and the cookies of a new private account with fictional data (`resources/demo/demo.json`). Refused and deleted after 24 hours |
| `GET /api/me/summary` | What the account contains |
| `GET /api/me/export` | All the user's data, as a JSON file. No password hash and no PDF |
| `DELETE /api/me` `{confirmation}` | 204. The confirmation is the password, or the e-mail address for a Google account |

## Lists and errors

Without parameters, a list is returned whole. `?page=1&size=20` returns one page, and the `X-Total-Count` header gives the total. Details: [pagination in the migration plan](../docs/MIGRATION.md#pagination-in-spring).

Errors always look like `{"error":{"code":"NOT_FOUND","message":"Élément introuvable."}}`:

| Status | Meaning |
|---|---|
| 400 | Invalid field, parameter or JSON |
| 401 | Not signed in |
| 403 | Signed in, but the role does not allow it: an AI analysis or a PDF in the demo |
| 404 | Unknown object, **or one that belongs to someone else** |
| 405 | Wrong method. No body |
| 409 | Address already used, or an analysis is already running |
| 413 | Body too large: 1 MB of JSON, or a PDF over 2 MB |
| 429 | Too many attempts. The message says when to try again |
| 500 | Unexpected error. The details are in the log only |
| 503 | The AI analysis has no key, or an e-mail could not be sent |

Next.js adds its own 502, with the code `API_UNAVAILABLE`, when this API does not answer.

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
| `config` | Settings, JSON format, background threads |
| `ai`, `reminder`, `demo`, `job` | One folder per feature: the call to Claude, the daily e-mail, the demo data, the timers |

**Why not return entities directly?** `User` contains the password hash: with DTOs, a field is only published if someone writes it down. The database and the JSON can also change separately. And in the other direction, a request DTO has no `userId` field, so nobody can give themselves another person's data.

## Choices worth knowing

- **Repositories extend `Repository`, not `JpaRepository`.** The latter adds `findById(id)` and `findAll()`, which ignore the owner. Here they do not exist, so they cannot be used by mistake.
- **Hibernate never changes the tables** (`ddl-auto: validate`). Only the Flyway files in `src/main/resources/db/migration` do. Never edit one that has already run: add a new file.
- **Ids and `updatedAt` are created in Java**, not in the database: the tables come from the old version, which worked this way.
- **A `PATCH` distinguishes three cases**: absent field (`null`), erased field (`Optional.empty()`) and new value (`Optional.of(...)`).
- **Ownership is checked in every service.** Each method takes the `userId` of the token and loads the object with it: someone else's object gives 404. When you add a route with an id, `OwnershipTest` fails until you add it to its list.
- **Call `touch()` in every update service**: `updatedAt` changes even when nothing else does, and lists are sorted by it.
