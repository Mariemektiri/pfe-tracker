# Moving the backend to Spring Boot

Plan for moving the PFE Tracker backend out of Next.js into a Java 17 Spring Boot API in `/backend`, while the Next.js frontend stays almost unchanged.

**Status, 16 December 2026:** phases 0 and 2 are done. In `/backend`, login, applications, status history, interviews, statistics and CV versions are written and tested (part of phases 3, 4 and 6). Nothing is deployed or connected to the frontend: the live application still runs entirely on Next.js.

The inventory comes from the code at commit `4b52b35`. JSON examples and statuses marked "observed" come from a local run of that version on 16 December 2026.

## 1. Summary

- **The REST API covers only part of what the UI uses.** There are 17 REST handlers, but the pages read the database directly and write through 27 Server Actions. Most of the migration is giving those reads and actions an HTTP equivalent.
- **Keep the browser talking only to Next.js.** Next.js calls Spring from the server. Pages, forms and Server Action signatures stay the same; only the inside of `src/lib/data/*` and of the actions changes.
- **Do not move the data.** Spring connects to the same PostgreSQL database and the same tables. This removes the largest risk: there is no export, no import and no id to convert.
- **Migrate one module at a time**, with a switch to go back to the old code.
- **One contract changes on purpose:** the AI analysis becomes a background job that the page polls.
- **The change adds no user-facing feature.** It adds a second service to host, secure and monitor, and one more network hop on every page.

### Decisions

| # | Subject | Decision |
|---|---|---|
| 1 | Version | **Spring Boot 4.1** (4.1.3) on **Java 17**. Open-source support [ends on 31 July 2027](https://endoflife.date/spring-boot): plan the move to 4.2 or later before that date. |
| 2 | Session | **Spring owns login and the session**: password, Google, and two JWTs in `HttpOnly` cookies. Auth.js disappears. This replaces the first decision (Auth.js keeps the session). See section 6. |
| 3 | AI analysis | **Asynchronous**: create a job, poll its status. See section 6. |
| 4 | Hosting | **Fly.io in Frankfurt**, next to the Neon database. See section 6. |
| 5 | Production data | Checked on 16 December 2026: **one automatic demo account** (no password, 24-hour expiry) with its 10 sample applications. No real user. The plan keeps the data anyway, because it costs nothing. See section 8. |

## 2. Current API routes

### Rules shared by all private routes

Source: `src/lib/api.ts`, `src/proxy.ts`, `src/lib/schemas.ts`.

| Rule | Behaviour |
|---|---|
| Identity | The user id comes from the session cookie, never from the URL or the body. The session version is checked in the database on every request. |
| Ownership | Every query filters by `userId`. Someone else's object gives the same 404 as a missing one, never 403. |
| Error format | `{"error":{"code":"…","message":"…"}}` |
| 400 `INVALID_INPUT` | Invalid field, unknown field in a body, or malformed JSON |
| 401 `UNAUTHENTICATED` | "Connexion requise." |
| 404 `NOT_FOUND` | "Élément introuvable." Also for an id that does not match `^c[a-z0-9]{8,40}$` |
| 413 `TOO_LARGE` | Body over 1,000,000 bytes |
| Headers | `Cache-Control: private, no-store`, plus the security headers of `next.config.ts` |
| Dates | ISO 8601 in UTC, always with milliseconds. `appliedAt` and `followUpAt` are days, but are returned as `2026-12-16T00:00:00.000Z` |
| Null values | Always present in the JSON, never omitted |

### Routes

In the "Auth" column, **Session + owner** means all the rules above.

| Method and path | Input | Success | Auth |
|---|---|---|---|
| `GET /api/applications` | Query: `status`, `q` (max 200), `followUpDue` (`true`/`false`), `sort` | 200, array of applications without `offerText` and `notes`, plus a computed `followUpDue` | Session + owner |
| `POST /api/applications` | Application body | 201, application | Session |
| `GET /api/applications/{id}` | None | 200, application with `interviews`, `statusChanges`, `cvAnalyses` (`id`, `cvName`, `createdAt`) and `sentCv` (without the file) | Session + owner |
| `PATCH /api/applications/{id}` | Partial application body | 200, application | Session + owner |
| `DELETE /api/applications/{id}` | None | 204 | Session + owner |
| `GET /api/applications/{id}/interviews` | None | 200, array, earliest first | Session + owner |
| `POST /api/applications/{id}/interviews` | Interview body | 201, interview. Also moves an earlier status to `INTERVIEW` | Session + owner |
| `GET /api/applications/{id}/cv` | None | 200, `application/pdf`, shown inline with the original file name | Session + owner |
| `PATCH /api/interviews/{id}` | Partial interview body | 200, interview | Session + owner |
| `DELETE /api/interviews/{id}` | None | 204 | Session + owner |
| `GET /api/cv-versions` | None | 200, array, latest update first | Session + owner |
| `POST /api/cv-versions` | `{name, content}` | 201, CV version | Session |
| `GET /api/cv-versions/{id}` | None | 200, CV version | Session + owner |
| `PATCH /api/cv-versions/{id}` | Partial `{name, content}` | 200, CV version | Session + owner |
| `DELETE /api/cv-versions/{id}` | None | 204 | Session + owner |
| `GET /api/me/export` | None | 200, JSON file `pfe-tracker-mes-donnees.json`. 429 `TOO_MANY_REQUESTS` after 10 per hour | Session |
| `GET /api/cron/reminders` | None | 200 `{sent, failed}`. 500 with the same body if an e-mail failed, 500 `NOT_CONFIGURED` without e-mail settings | `Authorization: Bearer <CRON_SECRET>`, constant-time comparison. Closed if the secret is not set |
| `GET`, `POST /api/auth/*` | Auth.js: `session`, `csrf`, `providers`, `signin`, `callback/{credentials,google,demo}`, `signout` | Auth.js format | Public, with the Auth.js CSRF token |

Values of `sort`: `updatedAt_desc` (default), `createdAt_desc`, `createdAt_asc`, `appliedAt_desc`, `appliedAt_asc`, `followUpAt_asc`. Missing dates go last and ties are sorted by id.

The browser calls only two of these data routes directly: the PDF link and the export link. The others are a tested public contract, but the UI does not use them.

<details>
<summary>Observed responses</summary>

`POST /api/applications` with `{"company":" A ","position":"B","status":"APPLIED"}`: 201

```json
{"id":"cmxqlsfmj0015k4ut3fn1m49z","userId":"cmxqlsf4g0000k4utquho72q5","company":"A","position":"B","offerUrl":null,"offerText":null,"status":"APPLIED","appliedAt":"2026-12-16T00:00:00.000Z","followUpAt":"2026-12-23T00:00:00.000Z","contact":null,"notes":null,"cvUrl":null,"createdAt":"2026-12-16T20:49:06.332Z","updatedAt":"2026-12-16T20:49:06.332Z"}
```

`POST /api/applications/{id}/interviews` with `{"date":"2027-01-15T10:00","type":"HR","mode":"REMOTE"}`, user in Paris: 201

```json
{"id":"cmxqlsfxm0018k4ut29tx0p8g","applicationId":"cmxqlsfmj0015k4ut3fn1m49z","date":"2027-01-15T09:00:00.000Z","type":"HR","mode":"REMOTE","location":null,"notes":null,"createdAt":"2026-12-16T20:49:06.730Z","updatedAt":"2026-12-16T20:49:06.730Z"}
```

`POST /api/applications` with `{"company":"","position":5,"userId":"x"}`: 400

```json
{"error":{"code":"INVALID_INPUT","message":"✖ Unrecognized key: \"userId\"\n✖ L'entreprise est obligatoire.\n  → at company\n✖ Invalid input: expected string, received number\n  → at position"}}
```

Other behaviour observed:

- An unknown query parameter is ignored; an unknown body field is refused.
- `PATCH` with `{}` returns 200 and still changes `updatedAt`.
- An unsupported method returns 405 with an empty body.

</details>

### Validation rules

Source: `src/lib/schemas.ts`. The forms use the same file in the browser, so **it stays in the frontend and Spring needs its own copy of the rules**. Text is trimmed and the null character is refused.

| Object | Fields |
|---|---|
| Application | `company`, `position`: required, 1–200. `offerUrl`, `cvUrl`: http(s), max 2,000. `offerText`, `notes`: max 50,000. `contact`: max 500. `status`: enum. `appliedAt`, `followUpAt`: `YYYY-MM-DD`, years 2000–2100 |
| Interview | `date`: ISO date-time, years 2000–2100; without an offset it is read in the user's time zone. `type`: `HR`, `TECHNICAL`. `mode`: `ONSITE`, `REMOTE`. `location`: max 500. `notes`: max 50,000 |
| CV version | `name`: 1–200. `content`: 1–50,000 |
| Analysis request | `cvVersionId`. `offerText`: 100–50,000 |
| Sent CV | 1–2,000,000 bytes, starts with `%PDF-`. The file name is cleaned and cut to 150 characters |
| Account | E-mail: trimmed, lowercase, max 254. New password: at least 12 characters and at most 72 bytes. Login password: 1–200. Name: 1–100. Time zone: valid IANA name |

For optional fields, three cases differ: **absent** means "do not change", **`null`** means "clear", and **`""`** becomes `null`.

## 3. Current Server Actions

A Server Action is a `POST` to the address of the page that uses it, with a `Next-Action` header. It has no stable path, so the contract to keep is its TypeScript signature. Unless noted, the output is:

```ts
type ActionResult = { ok: true; id: string } | { ok: false; error: string };
```

Private actions call `requireUser()`, which redirects to `/login`. Without any cookie, the proxy answers 401 first and the form shows "session expired". Success refreshes the pages with `revalidatePath("/", "layout")`.

The last column is the proposed Spring endpoint. **New** means it does not exist today.

### Private actions (19)

All require a session, and all check the owner of the object.

| Action | Input | Notes on output | Spring endpoint |
|---|---|---|---|
| `createApplicationAction` | Application body | | `POST /api/applications` |
| `updateApplicationAction` | `id`, application body | `company` and `position` required | `PATCH /api/applications/{id}` |
| `moveApplicationAction` | `id`, `status` | | `PATCH /api/applications/{id}` |
| `markFollowedUpAction` | `id` | Sets `FOLLOWED_UP` and clears `followUpAt` | `PATCH /api/applications/{id}` |
| `deleteApplicationAction` | `id` | | `DELETE /api/applications/{id}` |
| `analyzeCvAction` | `applicationId`, `{cvVersionId, offerText}` | Today: `id` of the analysis. With Spring: `id` of the job. Refused in the demo | **New** `POST /api/applications/{id}/analyses`, then `GET /api/analysis-jobs/{jobId}` ✅ |
| `saveSentCvAction` | `id`, form data `pdf` | Refused in the demo, 50 per 24 h. Up to 2 MB, so the 1 MB limit on JSON bodies must not apply | **New** `PUT /api/applications/{id}/cv` |
| `deleteSentCvAction` | `id` | | **New** `DELETE /api/applications/{id}/cv` |
| `createInterviewAction` | `applicationId`, interview body | | `POST /api/applications/{id}/interviews` |
| `updateInterviewAction` | `id`, interview body | | `PATCH /api/interviews/{id}` |
| `deleteInterviewAction` | `id` | | `DELETE /api/interviews/{id}` |
| `createCvAction` | `{name, content}` | | `POST /api/cv-versions` |
| `updateCvAction` | `id`, `{name, content}` | | `PATCH /api/cv-versions/{id}` |
| `deleteCvAction` | `id` | | `DELETE /api/cv-versions/{id}` |
| `detectTimeZoneAction` | `timeZone` | No output. Never replaces a saved time zone | **New** `PUT /api/me/detected-time-zone` |
| `saveTimeZoneAction` | `timeZone` | | **New** `PATCH /api/me` |
| `setEmailRemindersAction` | `enabled` (boolean) | | **New** `PATCH /api/me` |
| `resendVerificationAction` | None | Refused within 5 minutes of the last e-mail | **New** `POST /api/me/verification-email` |
| `deleteAccountAction` | `confirmation`: password, or e-mail for a Google account | 10 per 15 min, then signs out | **New** `DELETE /api/me` ✅ |

### Session and public actions (8)

| Action | Input | Output | Auth and limits | Spring endpoint |
|---|---|---|---|---|
| `logout` | None | None | Works even without a valid session. Signs out all devices | **New** `POST /api/auth/logout` ✅ |
| `login` | Form: `email`, `password`, `callbackUrl` | `{error}` or redirect | Public. Login limits (section 5) | **New** `POST /api/auth/login` ✅ |
| `register` | Form: `name`, `email`, `password`, `callbackUrl` | `{error}` or redirect | Public. 30 per hour per IP | **New** `POST /api/auth/register` ✅ |
| `loginWithGoogle` | Form: `callbackUrl` | Redirect to Google | Public | **New** `GET /api/auth/signin/google?callbackUrl=…` ✅ |
| `startDemo` | None | Redirect to `/dashboard`, or `/login?error=DemoUnavailable` | Public. 20 per hour per IP, 500 per 24 h in total | **New** `POST /api/auth/demo`, with an optional `{timeZone}` ✅ |
| `requestPasswordReset` | Form: `email` | `{sent: true}` or `{error}`. Same answer whether or not the account exists | Public. 20 per hour per IP, 3 per hour per e-mail | **New** `POST /api/auth/password-reset-requests` |
| `resetPasswordAction` | Form: `token`, `password` | `{invalidLink: true}`, `{error}`, or redirect to `/login?reset=1` | Public, signed link | **New** `POST /api/auth/password-resets` |
| `verifyEmailAction` | Form: `token` | `"verified"` or `"invalid"` | Public, signed link | **New** `POST /api/auth/email-verifications` |

✅ = written in Spring. Spring also has `POST /api/auth/refresh`, which has no equivalent today.

### Data read directly by pages

These reads have no REST route today. Spring must provide them, or the pages cannot leave Prisma.

| Function | Returns | Proposed endpoint |
|---|---|---|
| `getSessionUser` | `{id, name, email}`, or null if the session was cut | `GET /api/me` ✅ |
| `getUserSettings`, `getTimeZone`, `isDemoUser` | `email`, `emailVerified`, `emailReminders`, `timeZone`, `demoExpiresAt` | `GET /api/me` ✅ |
| `getAccountSummary` | `email`, `hasPassword`, number of applications and CVs | `GET /api/me/summary` ✅ |
| `getApplicationStats` | Totals, response rate, interviews obtained | `GET /api/me/stats` |
| `listUserInterviews` | `{upcoming, past}`, each with its application | `GET /api/interviews` |
| `getInterview` | Interview with its application | `GET /api/interviews/{id}` |
| `listSentCvs` | Applications that have a PDF or a CV link | `GET /api/sent-cvs` |
| `getCvAnalysis` | Analysis with its application and CV version | `GET /api/applications/{id}/analyses/{analysisId}` ✅ |
| `getRemaining`, `isAnalysisConfigured` | `remaining`, `resetAt`, `configured` | `GET /api/me/analysis-quota` ✅ |

`listApplications`, `getApplication`, `listCvVersions` and `getCvVersion` already match an existing route. `isGoogleConfigured` only reads an environment variable and stays in Next.js.

In Spring ✅: `GET /api/me/export`, `GET /api/me/stats`, `GET /api/interviews`, `GET /api/interviews/{id}`, and one more, `GET /api/applications/{id}/status-changes` (the history alone, latest first).

### Pagination in Spring

The current API has none. To keep the same contract, it is optional: without parameters, the answer is exactly the same as today.

| Subject | Rule |
|---|---|
| Lists | Applications, status history, interviews of an application, all interviews |
| Parameters | `page` from 1, `size` from 1 to 100 (20 if only `page` is given). Anything else: 400 |
| Body | Still a plain array. The total is in the `X-Total-Count` header |
| `GET /api/interviews` | Only `past` is paginated, and the header counts the past ones. `upcoming` is always complete |

The board and the dashboard need every application, so they must not send these parameters.

### Rules hidden in the data layer

These are not visible in the routes, so they are easy to lose in a rewrite:

- Creating an application as `APPLIED` without a date sets `appliedAt` to today **in the user's time zone**.
- Creating as `APPLIED`, or moving from `TO_APPLY` to `APPLIED`, proposes `followUpAt` = `appliedAt` + 7 days. An explicit `null` means "no follow-up" and wins.
- Moving to `FOLLOWED_UP` clears a follow-up date that has been reached.
- A `StatusChange` row is written at creation, then only when the status really changes, in the same transaction.
- "Follow-up due" means `followUpAt` ≤ today in the user's time zone **and** status `APPLIED` or `FOLLOWED_UP`.
- An interview stays "upcoming" for one hour after it starts.
- Response rate = (`INTERVIEW` + `OFFER` + `REJECTED`) ÷ (all except `TO_APPLY`), rounded, and null when nothing was sent.

## 4. Prisma schema

Copied from `prisma/schema.prisma`, comments removed.

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

enum ApplicationStatus {
  TO_APPLY
  APPLIED
  FOLLOWED_UP
  INTERVIEW
  OFFER
  REJECTED
}

enum InterviewType {
  HR
  TECHNICAL
}

enum InterviewMode {
  ONSITE
  REMOTE
}

model User {
  id                 String    @id @default(cuid())
  name               String?
  email              String    @unique
  emailVerified      DateTime?
  image              String?
  emailReminders     Boolean   @default(true)
  verificationSentAt DateTime?
  timeZone           String?
  passwordHash       String?
  sessionVersion     Int       @default(0)
  demoExpiresAt      DateTime?
  createdAt          DateTime  @default(now())
  updatedAt          DateTime  @updatedAt

  accounts     Account[]
  applications Application[]
  cvVersions   CvVersion[]

  @@index([demoExpiresAt])
}

model Account {
  id                String  @id @default(cuid())
  userId            String
  type              String
  provider          String
  providerAccountId String
  refresh_token     String? @db.Text
  access_token      String? @db.Text
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String? @db.Text
  session_state     String?

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
  @@index([userId])
}

model RateLimit {
  key     String   @id
  count   Int
  resetAt DateTime @db.Timestamptz(3)

  @@index([resetAt])
}

model Application {
  id         String            @id @default(cuid())
  userId     String
  company    String
  position   String
  offerUrl   String?
  offerText  String?           @db.Text
  status     ApplicationStatus @default(TO_APPLY)
  appliedAt  DateTime?         @db.Date
  followUpAt DateTime?         @db.Date
  contact    String?
  notes      String?           @db.Text
  cvUrl      String?
  createdAt  DateTime          @default(now())
  updatedAt  DateTime          @updatedAt

  user          User           @relation(fields: [userId], references: [id], onDelete: Cascade)
  interviews    Interview[]
  statusChanges StatusChange[]
  cvAnalyses    CvAnalysis[]
  sentCv        SentCv?

  @@index([userId, status])
  @@index([userId, followUpAt])
}

model StatusChange {
  id            String             @id @default(cuid())
  applicationId String
  from          ApplicationStatus?
  to            ApplicationStatus
  changedAt     DateTime           @default(now())

  application Application @relation(fields: [applicationId], references: [id], onDelete: Cascade)

  @@index([applicationId, changedAt])
}

model Interview {
  id            String        @id @default(cuid())
  applicationId String
  date          DateTime      @db.Timestamptz(3)
  type          InterviewType
  mode          InterviewMode
  location      String?
  notes         String?       @db.Text
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt

  application Application @relation(fields: [applicationId], references: [id], onDelete: Cascade)

  @@index([applicationId])
}

model CvVersion {
  id        String   @id @default(cuid())
  userId    String
  name      String
  content   String   @db.Text
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  user     User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  analyses CvAnalysis[]

  @@index([userId])
}

model SentCv {
  applicationId String   @id
  fileName      String
  size          Int
  pdf           Bytes
  addedAt       DateTime @default(now())

  application Application @relation(fields: [applicationId], references: [id], onDelete: Cascade)
}

model CvAnalysis {
  id            String   @id @default(cuid())
  applicationId String
  cvVersionId   String?
  cvName        String
  model         String
  result        Json
  createdAt     DateTime @default(now())

  application Application @relation(fields: [applicationId], references: [id], onDelete: Cascade)
  cvVersion   CvVersion?  @relation(fields: [cvVersionId], references: [id], onDelete: SetNull)

  @@index([applicationId, createdAt])
  @@index([cvVersionId])
}
```

What Spring must know about the real tables:

| Fact | Consequence for Java |
|---|---|
| Table and column names are case-sensitive: `"StatusChange"`, `"userId"` | Quote all identifiers and turn off the naming strategy that produces `status_change` |
| Ids and `updatedAt` are **generated by Prisma, not by PostgreSQL** | Java must generate both, or inserts fail |
| `ApplicationStatus`, `InterviewType` and `InterviewMode` are native PostgreSQL enums | Map them as native enums, not as plain text |
| Most dates are `timestamp(3)` **without time zone**, holding UTC. `Interview.date` and `RateLimit.resetAt` are `timestamptz(3)` | Force UTC in the JDBC layer, whatever the server's time zone |
| `appliedAt` and `followUpAt` are `DATE` | Use `LocalDate` in Java, and write midnight UTC in the JSON |
| `CvAnalysis.result` is `jsonb`, `SentCv.pdf` is `bytea` | Never load the PDF together with the application |
| Deletions cascade in the database. Deleting a CV version sets `CvAnalysis.cvVersionId` to null | Let the database do it; do not repeat it in JPA |
| Some `StatusChange` ids start with `init_` (created by a migration) | Do not validate stored ids against the URL id format |

## 5. How it works today

### Authentication

**Session.** Auth.js 5 (beta) stores the session in an encrypted JWT (`A256CBC-HS512`, key derived from `AUTH_SECRET` with HKDF). It sits in an `HttpOnly`, `SameSite=Lax` cookie named `authjs.session-token`, with a `__Secure-` prefix in HTTPS, and expires after 7 days without activity. There is no session table.

Each request goes through three checks:

1. `src/proxy.ts` only decrypts the cookie. Without one, it redirects to `/login` or answers 401. Public pages: `/`, `/login`, `/forgot-password`, `/reset-password`, `/verify-email`.
2. The page, route or action compares the cookie's `sessionVersion` with `User.sessionVersion`. If they differ, the session is refused. Logging out or changing the password increases the number, which signs out **every device**.
3. Every SQL query filters by the user's id.

**Login methods.**

- **Password**: bcrypt, cost 12, hashes starting with `$2b$`. Attempts are counted before the check. An unknown e-mail is compared with a dummy hash, so the response time reveals nothing.
- **Google**: the e-mail is lowercased and Google's tokens are not stored. A Google login never merges automatically with an existing password account.
- **Demo**: see below.

**E-mail links.** No token table. The link contains `id.expiry.signature`, where the signature is `HMAC-SHA256(AUTH_SECRET, JSON([purpose, id, expiry, state]))`.

| Link | Validity | `state` | Stops working when |
|---|---|---|---|
| Confirm e-mail | 24 h | e-mail | The e-mail changes |
| Reset password | 1 h | e-mail, password hash, session version | The password changes, so it works once |

**Rate limits.** Counted in the `RateLimit` table by one atomic SQL query. The key is an HMAC, so no e-mail or IP is stored in clear.

| Limit | Value |
|---|---|
| Login, per IP / per e-mail + IP / per e-mail | 100 / 10 / 50 per 15 min. A successful login is not counted |
| AI analysis, per user / in total | 5 / 200 per 24 h |
| PDF upload, per user | 50 per 24 h |
| Export / account deletion, per user | 10 per hour / 10 per 15 min |
| Registration, demo, password reset | See section 3 |

The IP comes from `x-real-ip`, which is trusted because Vercel sets it.

### AI analysis

Source: `src/app/(app)/applications/[id]/analyses/actions.ts`, `src/lib/cv-analysis.ts`, `src/lib/cv-analysis-result.ts`. The order matters:

1. Validate the input, then load the application and the CV of this user.
2. Save the pasted offer text, so that it is not lost if the analysis fails.
3. Refuse for a demo account, or if `ANTHROPIC_API_KEY` is missing.
4. Count one attempt for the user, then one for the whole application. If the total is reached, the user's attempt is given back.
5. Call Claude: model `claude-haiku-5-5`, effort `high`, 16,000 tokens at most, 170 seconds at most. The CV and the offer are sent as two separate documents, with a French system prompt that forbids inventing anything, and a fixed JSON output format.
6. On a technical error, give both attempts back. A refusal or an incomplete answer is counted.
7. Check in code that every CV extract quoted by the AI really exists in the CV. The ones that don't are saved in `unknownQuotes` and flagged in the UI.
8. Save the result as JSON in `CvAnalysis`.

The call is synchronous: the page waits, with a limit of 180 seconds (`maxDuration`). The logs never contain the CV or the offer. This feature has never been run with a real API key.

### Reminders

`vercel.json` declares 24 daily cron jobs, one per hour, which all call `GET /api/cron/reminders`. Each call:

1. Deletes expired rate limits and expired demo accounts.
2. Finds users with reminders on and a confirmed e-mail, for whom it is now **between 7:00 and 7:59 local time**.
3. Collects follow-ups due today, late follow-ups, and tomorrow's interviews (except rejected applications).
4. Sends one e-mail per user through Resend, 150 ms apart.

Two calls in the same hour do not send two e-mails: Resend receives the idempotency key `reminder/<userId>/<day>`, valid for 24 hours. Real sending through Resend has never been tested.

### Demo mode

Each click on the demo button creates **a separate temporary account**: "Camille Exemple", with a random `@demo.invalid` address and an expiry 24 hours later (`demoExpiresAt`). In one transaction it receives 2 CV versions, 10 applications with their history and interviews, 1 handwritten analysis, 2 PDFs generated in code and 3 CV links. All dates are relative to today.

AI analysis, PDF upload and e-mails are off for these accounts. Expired accounts are deleted by the hourly cron job and whenever a new demo is created; the cascade deletes their data.

## 6. Target architecture

```text
Browser ──► Next.js (Vercel) ──────────────► Spring Boot API ──► PostgreSQL (Neon)
            pages and forms                  login, session         same tables
            Server Actions, now thin         rules, security
            /api/* forwarded to Spring       SQL, e-mails, AI
                                               ▲
                                               └──► Google (login)
```

### What changes in the frontend

| Part | Change |
|---|---|
| Pages, components, forms | None, except six components that import enums from the Prisma client. They will import them from a new plain TypeScript file, as will `schemas.ts`, `application-status.ts` and `applications/actions.ts` |
| `src/lib/data/*` | Same function names, arguments and return values. The inside becomes an HTTP call, and ISO strings are turned back into `Date` objects |
| Server Actions | Same signatures. They call Spring, map the error, then call `revalidatePath` |
| `src/lib/schemas.ts`, `src/lib/dates.ts` | Stay, for the forms and for display |
| `/api/*` routes | Replaced by one catch-all route that forwards to Spring, `/api/auth/*` included |
| `src/auth.ts`, `src/proxy.ts` | Auth.js is removed. The proxy renews an expired access token before the page is rendered |

**Why a forwarding route, and not a `rewrite` in `next.config.ts`?** The route must add the visitor's address and a secret that proves it comes from Next.js, and drop the same headers when the browser sends them.

### Login and session

Spring signs two JWTs (HS256) and puts each one in its own cookie. No session is stored on the server.

| Cookie | Lasts | Use |
|---|---|---|
| `__Host-access_token` | 15 minutes | Opens the API |
| `__Host-refresh_token` | 7 days, restarted at each renewal | Only obtains a new pair of tokens |
| `__Host-google_login` | 10 minutes | Remembers a Google login in progress: `state`, `nonce`, PKCE secret, page to return to |

All three are `HttpOnly`, `Secure`, `SameSite=Lax` and `Path=/`.

```text
Password     1. POST /api/auth/login {email, password}
             2. Count the attempt, then compare with the BCrypt hash
             3. Answer {id, name, email} + the two cookies

Google       1. GET /api/auth/signin/google → redirect to Google
             2. GET /api/auth/callback/google?code=…&state=…
             3. Check the state, exchange the code, check Google's ID token
             4. Find or create the account → the two cookies, back to the page

Request      1. Read the access cookie: signature, expiry, purpose
             2. Load the user: same session version? → role
             3. Run a query filtered by the user's id → data, or 404

Expired      POST /api/auth/refresh with the refresh cookie → two new cookies, or 401
Logout       Session version + 1 in the database, cookies erased
```

| Claim | Use |
|---|---|
| `sub` | User id. No name or e-mail: a JWT is signed, not encrypted |
| `sv` | Session version, compared with `User.sessionVersion` on each request. Logout and password change are therefore immediate, on every device |
| `use` | `ACCESS`, `REFRESH` or `GOOGLE_LOGIN`: a token cannot serve another purpose |
| `iat`, `exp` | Dates |

**Roles** come from the database, never from the token: `ROLE_DEMO` when `demoExpiresAt` is set, otherwise `ROLE_USER`. AI analysis and PDF upload will require `ROLE_USER`.

**Ownership (IDOR)**: a role does not say who owns a row. Every service method receives the user id from the token and loads the object with a query that contains it. Another user's id gives 404, exactly like a missing one. A test runs every route that has an id with a second account, and fails if a new route is not in its list.

**The browser must keep talking to Next.js only.** Vercel and Fly.io are two different sites: cookies set directly by the API would be third-party cookies, which browsers block or restrict. Through the forwarding route, they belong to the application's own address. The alternative is a custom domain with `app.` and `api.` subdomains. CORS accepts the address of Next.js and nothing else, and also refuses writes sent by another site.

**What this decision costs**, compared with keeping Auth.js:

- **Everyone signs in again** on the day of the switch, because the cookies are different. Accounts and passwords do not change. Going back signs everyone out too.
- Login must switch **first**, not in phase 6, because every other module needs the session. The demo button must be ready at the same time.
- Until the last module has moved, the modules left in Next.js must accept Spring's access cookie. They have the same `AUTH_SECRET`, so they can check it.
- The login code is now ours to maintain.

**Known limit:** refresh tokens are not tracked one by one. A stolen one works until the next logout or password change, and its thief can renew it. Detecting the theft needs a table of sessions.

### AI analysis as a background job ✅

An analysis can take up to 170 seconds. No request should stay open that long: a network cut loses the answer, and hosts cut long requests.

| Endpoint | Answer |
|---|---|
| `POST /api/applications/{id}/analyses` with `{cvVersionId, offerText}` | **202** `{id, status: "QUEUED"}` at once. Without creating a job: 400, 404, 403 (demo), 409 `ANALYSIS_RUNNING` (one is already in progress), 429 (limit, or too many in progress) or 503 `NOT_CONFIGURED` |
| `GET /api/analysis-jobs/{jobId}` | 200 `{id, status, analysisId, error}`. `status`: `QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`. 404 for another user's job |

1. Spring runs the same checks as today in the same order (section 5), counts the attempt, saves the job and returns its id.
2. A small thread pool (2 at a time, 4 waiting) calls Claude, checks the extracts and saves the `CvAnalysis`.
3. The form asks for the status every 3 seconds. On success it opens the analysis page, which already exists. On failure it shows `error`, in French, as today.
4. If the user leaves the page, the job goes on. The analysis appears in the application, as today.

**New table `CvAnalysisJob`**, created by `V2__background_jobs.sql`: `id`, `applicationId` (cascade), `status`, `error`, `analysisId`, `createdAt`, `finishedAt`. Finished jobs are deleted after a day; the analysis stays. A partial unique index allows only one active job per application, so a double click does not pay twice.

**If Spring restarts during a job**, the job would stay `RUNNING` forever. Rule: a job unfinished after 10 minutes becomes `FAILED` and the attempt is given back. Ten minutes, because a job may wait for two others: 3 × 170 seconds = 8.5 minutes. The rule is applied by the hourly cleanup, when a status is read and before a new analysis. A job is **never restarted automatically**, because each call is paid. No timer polls the database more than once an hour, which would keep Neon awake.

**The limits** (5 per user and 200 in total per 24 hours) use Bucket4j, with its counters in the table `AnalysisQuota`. They are separate from the counters of Next.js: the module must therefore be switched at once, or a user would have 5 analyses on each side.

**In the frontend**, only the analysis form changes: it polls instead of waiting. `maxDuration = 180` disappears.

### Hosting

Prices read on the official pages on 16 December 2026, in US dollars, before tax. The database is already in Frankfurt (`aws-eu-central-1`) and a Neon project [cannot change region](https://neon.com/docs/introduction/regions).

| | [Render](https://render.com/pricing) | [Railway](https://railway.com/pricing) | [Fly.io](https://docs.fly.io/about/pricing) |
|---|---|---|---|
| Frankfurt | **Yes** | **No.** Nearest: Amsterdam | **Yes** (`fra`) |
| 512 MB, always on | $7 per month | $5 per month plan, with $5 of usage included. 512 MB of memory alone uses it all; CPU is extra | $3.69 in the cheapest region. Frankfurt costs more: about $4.26 (estimate below) |
| More memory | 2 GB: $25 | $10 per GB, plus CPU | 1 GB in Frankfurt: $7.73 |
| Free offer | 512 MB, 750 hours per month, "not for production" | $5 of usage per month, 0.5 GB, no card | $5 of usage per month, **card required**, personal organization only |
| Sleep | Free: after 15 minutes | Free: after 5 to 10 minutes without outbound traffic. Paid: always on | Optional, off if you choose |
| Wake-up given by the host | About one minute | Not given. The first request may get a 502 | About 2 seconds, **plus the start of the app** |

Fly.io estimate for Frankfurt: 1 GB costs $7.73 there and $6.70 in the cheapest region, so 7.73 ÷ 6.70 ≈ 1.154; then 3.69 × 1.154 ≈ **$4.26**. The exact price is in the [pricing page](https://docs.fly.io/about/pricing), by choosing `fra`.

**Measured on the real project** (Docker, 1 CPU, 512 MB): the app uses **316 MB** after 300 requests, and takes **about 50 seconds to start** on this machine. After the AI, e-mail and demo modules, it was about 360 MB, after 13 demos and 8 exports. So 512 MB is enough for now, but a host that sleeps would make the first visitor wait more than a minute. It must stay on.

**Choice: Fly.io, Frankfurt, one 512 MB machine always on** (`auto_stop_machines = "off"`).

- Same region as the database, and the lowest price for a service that never sleeps.
- It should fit in the $5 of free monthly usage. **Careful:** [above $5](https://docs.fly.io/about/free-plan), the whole month is billed from the first cent, not just the excess. Watch the first month.
- **Second choice: Render at $7**, with a fixed price and the simplest setup. Choose it if you do not want to give a card for usage billing or manage a `fly.toml`.
- Railway is out: it has no Frankfurt region.

## 7. Step-by-step plan

Each phase ends with a working, deployable application. Until phase 9, going back means switching the module to the old code: both versions read and write the same tables.

**Rule for phases 3 to 8:** one module has one writer at a time, and a database migration may only **add** things, so that the old code keeps working.

### Phase 0: Decide and check ✅

Decisions: section 1. Production content: section 8.

### Phase 1: Fix the contract, still without Java

- Write an OpenAPI file from section 2, plus the new endpoints of section 3.
- Extend `tests/security.test.ts` into contract tests that compare exact JSON, statuses and headers, including the traps of section 9. They run over HTTP, so they can later test Spring. Their test data must no longer depend on Prisma.
- Move the enums and shared types out of `src/generated/prisma`.

**Done when:** the contract tests pass against the current application.

### Phase 2: Spring project ✅

Done before phase 1, which it does not depend on. In `/backend`:

- Spring Boot 4.1.3, Java 17, Maven. Everything is closed except the health check.
- `V1__baseline.sql` creates exactly the tables of the 11 Prisma migrations. A test compares the two structures.
- Entities, repositories filtered by owner, and DTOs with the validation rules of `schemas.ts`.
- `docker-compose.yml` with PostgreSQL 18, and a Java job in CI.

How the code is organised: [backend/README.md](../backend/README.md).

### Phase 3: Deployment, login and first module (CV versions)

Written and tested in `/backend` ✅: login, registration, Google, tokens, roles, CORS, rate limits, error format, CV versions, demo account.

Remaining:

- Create the Fly.io service, with a `Dockerfile` and two database roles: one for Flyway, and one for the app that cannot change tables.
- Make Flyway the owner of the schema (section 8). It comes this early because phase 7 needs a new table.
- In Next.js: the forwarding route, the renewal in `src/proxy.ts`, the login forms, the HTTP client in `src/lib/data`, and a `requireUser()` that reads the new cookie. Remove Auth.js.
- Measure page times against the current version.

**Done when:** contract and access-control tests pass through Spring, and the added delay is acceptable. **If it is not, stop here:** little has been spent.

### Phase 4: Applications, interviews, sent CVs, statistics

Written and tested ✅: the existing routes for applications and interviews, reading a PDF, the rate-limit table. Also the status history, statistics, interviews page and pagination. Remaining: PDF upload and deletion, `GET /api/sent-cvs`, and the switch.

**Checked on 16 December 2026:** the Next.js functions and the Spring API ran on the same temporary database. 2,267 results were compared (1,046 reads of the same rows, then the same writes on both sides, in three time zones): no difference. Ids and creation dates of written rows were ignored, as was the order of the keys in `byStatus`.

- Migrate them together, because an interview can change an application's status.
- Port the tests for dates, statistics and access control to JUnit.

**Done when:** contract tests and Playwright pass with this group on Spring.

### Phase 5: Settings and account

Written and tested ✅: summary, export and account deletion. Remaining: settings and time zone (`PATCH /api/me`, `PUT /api/me/detected-time-zone`), and the switch.

- Migrate settings, time zone, summary, export and account deletion. Deletion needs the bcrypt check, so test it here with real hashes.
- Leave `resendVerificationAction` for phase 6, with the other e-mails.

**Done when:** an export made by Spring equals an export made by the old code for the same account, except `exportedAt`.

### Phase 6: E-mail links

Login and registration moved to phase 3.

- Port the signed links (confirm the address, new password) and their e-mails.
- Reuse `AUTH_SECRET` and the exact signature format, so links already sent still work and going back stays possible.

**Done when:** a link created by the old code works in Spring, and the reverse.

### Phase 7: AI analysis, as a background job

Written and tested with a fake Claude server ✅: the job, the endpoints, the limits and the extract check. The prompt is a copy in `backend/src/main/resources/ai/system-prompt.txt`; a test fails if it differs from the TypeScript one. Remaining: a test with a real key, the form that polls, and the switch.

**Done when:** one analysis works with a real key; each failure gives the attempt back or counts it as today; a job interrupted by a restart ends as `FAILED` with the attempt given back.

### Phase 8: Reminders

Written and tested with a local mail server ✅. This replaces the first plan, which kept the Vercel cron jobs:

- An `@Scheduled` job runs **every hour**, at five past, and writes to the users for whom it is now between 7:00 and 7:59. One job a day could not be 7:00 in every time zone. Each user still receives at most one e-mail a day.
- The table `SentReminder` has one row per user and day, written before the sending: two servers cannot both send it.
- E-mails leave by SMTP (Spring Mail). With Resend: host `smtp.resend.com`, user `resend`, the API key as password.
- The server must be running at that moment: if it is stopped during the whole hour, the users of that time zone receive nothing that day.

**On the day of the switch**, remove the cron jobs from `vercel.json` before setting `SMTP_HOST` in Spring. Nothing proves that Resend compares the keys of its API with those of SMTP, so two active senders could write twice.

**Done when:** for the same data and time, old and new code produce the same list of reminders. Done, see below.

### Comparison of phases 3, 5, 7 and 8

**Run on 17 December 2026:** Next.js functions and Spring API on the same temporary database, with a fake Claude server and a local mailbox. 3,277 results compared, no difference: the request sent to Claude, 3,063 CV extracts, 4 demo accounts (one per time zone) with their PDFs, exports, and 54 reminder e-mails (recipient, subject, text, HTML). Ids were ignored and creation dates compared to the minute.

It revealed two things:

- **A bug in the Next.js code, now fixed:** an extract containing a hyphen ("back-end", "2023-2024") made the extract check fail after the call to Claude, so the attempt was lost.
- **Java keeps its own list of time zones.** Version 17.0.1, from 2021, does not know `Europe/Kyiv` and is wrong for `Antarctica/Casey`. Deploy with a recent update of Java 17.

### Phase 9: Clean up

- Remove Prisma and its migrations (and `SchemaTest`, which reads them), `bcryptjs`, the Anthropic and Resend packages, unused code and unused Vercel variables.
- Update the README, `DESIGN.md`, `SECURITY.md` and `DEPLOYMENT.md`.

### Where the variables go

| Variable | Next.js | Spring |
|---|---|---|
| `AUTH_SECRET` | Yes until phase 9, to check the access cookie. **Same value in both** | Yes: tokens, e-mail links and rate-limit keys |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Removed with Auth.js | Yes. The return address registered at Google does not change |
| `DATABASE_URL`, `DIRECT_URL` | Removed in phase 9 | Yes, as `DATABASE_JDBC_URL`, `DATABASE_USERNAME` and `DATABASE_PASSWORD`, with the **direct** address: Spring has its own small pool |
| `APP_URL` | Removed in phase 9 | Yes: the only CORS origin, and the base of redirects |
| `ANTHROPIC_API_KEY`, `EMAIL_FROM` | Removed in phase 9 | Yes |
| `RESEND_API_KEY` | Removed in phase 9 | Yes, as `SMTP_PASSWORD`, with `SMTP_HOST` |
| `CRON_SECRET` | Removed with the Vercel cron jobs | No: the job is inside the server |
| New: Spring address | Yes | No |
| New: `PROXY_SECRET` | Yes | Yes. Proves that the visitor's address was sent by Next.js |

## 8. Existing data

### What is in production

Read-only check on 16 December 2026, counting rows without reading their content:

| Table | Rows | | Table | Rows |
|---|---|---|---|---|
| User | 1 | | StatusChange | 21 |
| Application | 10 | | CvAnalysis | 1 |
| Interview | 6 | | RateLimit | 1 |
| CvVersion | 2 | | Account, SentCv | 0 |

The single user is a demo account, and the analysis is the handwritten example. **There is no real data to lose today.** Starting again from an empty database would be acceptable. The plan still keeps the data, because real accounts may appear before phase 3: **repeat this check on the day**.

**The JSON export is not a backup.** The "Mes données" file contains neither the PDFs nor the password (by design), and nothing imports it. Real data must be protected with a Neon branch.

### Method: same database, new schema owner

The rows do not move. What changes is the tool that manages the tables: Prisma Migrate today, Flyway afterwards. **Two tools must never change the same schema.** Prisma Client keeps reading and writing the same tables until phase 9; it does not mind an extra table.

Today, `npm run db:deploy` runs in every Vercel build (`vercel.json`). It must go when Flyway starts.

**Already rehearsed** on 16 December 2026, on a local database created by Prisma and filled by the real Next.js code:

| Step | Result |
|---|---|
| Start Spring without preparation | **Refused**, because the database is not empty. Nothing is changed by accident |
| Start it once with `baseline-on-migrate` | Flyway records version 1 as done, without running it. Hibernate accepts every table |
| Compare the data before and after | 54 rows, same checksum |
| Start again normally | "Up to date" |
| Run Prisma's `migrate deploy` afterwards | "No pending migrations": going back is possible |

**On the day**

1. Pause deployments. Count the rows again.
2. Create a Neon branch (an instant copy) as a restore point. If there is real data, rehearse on a second branch first, and run the checks below on it.
3. Record the row count and the checksum of each table.
4. Release Next.js without `db:deploy`.
5. Start Spring once with `SPRING_FLYWAY_BASELINEONMIGRATE=true`, then **remove this variable**: it would hide a wrong database address later.
6. Compare the counts and checksums. Log in, open an application, download a PDF, open an old analysis.

**How the result is verified**

- **Nothing lost or changed:** same number of rows and same checksum for each table, while writes are stopped.
- **Files intact:** the size stored with each PDF equals its real size.
- **Readable by Java:** Hibernate validates the structure, and these queries find values Java could refuse:

```sql
SELECT DISTINCT "timeZone" FROM "User" WHERE "timeZone" IS NOT NULL;
SELECT left("passwordHash", 7) AS format, count(*) FROM "User" GROUP BY 1;
SELECT count(*) FROM "SentCv" WHERE size <> octet_length(pdf);
SELECT count(*) FROM "User" WHERE email <> lower(email);
```

- **Same content through the API:** for one account, the export made by Spring equals the one made by Next.js (phase 5).

**Go back:** put `db:deploy` back. Flyway has only added its own history table, and later migrations only add things. The Neon branch is the last resort: **everything written since would be lost**.

### If a separate database is required

Avoid it unless there is a strong reason. It needs `pg_dump` and `pg_restore` with writes stopped, never a script that rewrites rows. Keep all ids, hashes and dates as they are. Compare, for each table, the row count and a checksum of the sorted rows, and compare a checksum of each PDF. Keep the old database read-only until the new one is trusted.

### Personal data

Production copies contain CVs, contacts and password hashes. Delete rehearsal branches after use, never use them in CI, and delete the restore point at a date fixed in advance: accounts deleted by their owners still exist in it.

## 9. Risks

### Data

| Risk | Effect | Prevention |
|---|---|---|
| Hibernate changes the schema by itself | Columns altered or lost | `validate` mode only, and a database role that cannot change tables |
| Prisma and Flyway both active | Deployments fail, or structures diverge | One owner, changed once (phase 3) |
| Dates read in the server's time zone | Every date shifted by one or two hours, **with no error** | Force UTC, and test with the JVM set to another zone |
| `baseline-on-migrate` left on | Spring accepts a wrong, non-empty database | Off by default; used once, then removed |
| Old and new code write by different rules | Missing history, wrong follow-up dates | One writer per module, same tests on both |
| A missing `userId` filter in one repository | A user sees another user's data | Port `access-control.test.ts` first, and run the two-account tests on every endpoint |

### Contract

These differences are known in advance. Each one needs a contract test.

| Trap | Today | Default in Java |
|---|---|---|
| Milliseconds | `…T00:00:00.000Z` | `…T00:00:00Z` for a whole second (checked). **Handled** in `JsonConfig` |
| `PATCH {}` | Changes `updatedAt` (observed), which is the default sort order | Hibernate writes nothing if nothing changed. **Handled** by `touch()`, called by each update service |
| Absent, `null` or `""` in a `PATCH` | Three different meanings | A simple Java object cannot tell absent from `null`. **Handled** with `Optional` fields |
| Two changes of the same object at once | Only the fields sent are written | Hibernate rewrites every column, and one request undoes the other. **Handled** with `@DynamicUpdate` |
| Unknown body field | 400 | Often ignored. **Handled**: refused, like a number sent for a text |
| Hour that exists twice when clocks go back, `2026-10-25T02:30` in Paris | Second one, `01:30Z` (checked) | First one, `00:30Z` (checked). Outside Europe the current result can be the first one instead. **Handled** in `UserTime`, which repeats the calculation of `dates.ts` |
| Time zone names | Accepts `europe/paris` and `EST` (checked) | Both refused by `ZoneId.of` (checked with Java 25). **Handled** in `UserTime` |
| Text length | Counted as JavaScript does, in UTF-16 units | `String.length()` is the same, but passwords are limited in **bytes** |
| Text comparison of CV extracts | Unicode-aware regular expressions | Java needs its Unicode options turned on |

Our own French messages must stay identical, because the UI shows some of them. The English messages generated by Zod (`Invalid input: expected string…`) are not worth copying: keep the code `INVALID_INPUT` and the field names.

### Security

| Risk | Prevention |
|---|---|
| The Spring address is public on the internet | Refuse every request without a valid token, except the health check and the login routes (already the case) |
| `AUTH_SECRET` leaks: anyone who has it can create a token for any user | Mark it as secret on both hosts. Replacing it signs everyone out and cancels the e-mail links |
| A script injected in a page (XSS) | It cannot read the `HttpOnly` cookies, but it can act while the page is open. Keep the Content-Security-Policy of `next.config.ts` |
| Another site sends a request with the user's cookies (CSRF) | `SameSite=Lax`, and any request with a foreign `Origin` is refused |
| A role is checked but not the owner | Both are needed. The repositories have no method without `userId` for user data |
| Wrong visitor IP: all visitors share the Next.js server's IP, and one attacker blocks every login | Next.js sends the address with `PROXY_SECRET`. Without that secret, the header is ignored. If the variable is forgotten, all visitors share one limit |
| Existing passwords stop working | Current Spring Security accepts `$2b$` hashes, but defaults to cost 10 and `$2a$`: `$2b$` and cost 12 are set. **Tested** with a hash made by the current code |
| Passwords over 72 bytes | Current Spring Security refuses to **hash** them but still **checks** them. Keep validating before hashing |
| Secrets in two places | Replace the keys that leave Next.js once phase 9 is done |

### Operations

| Risk | Prevention |
|---|---|
| Slower pages: each read gains a network hop | Same region, parallel calls, and the go/no-go measure of phase 3 |
| Spring restarts: about 50 seconds without API | A host without sleep, releases at quiet hours, a clear error message |
| An analysis is interrupted by a restart | The 10-minute rule: the job fails and the attempt is given back |
| The free usage of Fly.io is exceeded | The whole month is billed. Check usage during the first month |
| A write times out but was saved | Never retry a `POST` automatically. The current message "not saved" could then be wrong |
| Connections to Neon: pool too large, or cut when the database sleeps | A small pool, tested after a sleep. Check that health checks do not keep the database awake and use up the plan |
| Frontend and backend released separately | Spring first, with additions only; then Next.js; removals last |
| Two codebases to maintain | Validation rules exist twice (Zod and Java): test both with the same examples |

## 10. Not verified

- The real delay between Vercel, Fly.io and Neon, and the exact Fly.io price for 512 MB in Frankfurt.
- Fly.io, the two database roles and the forwarding route: designed here, not built yet.
- Claude, Resend and Google with real keys: they have not been tested in the **current** version either. Spring's Google login was tested against a local server that plays Google's role. Test them before migrating, or a failure could come from either side.
- The new cookies in a real browser. Safari is said to refuse `Secure` cookies on `http://localhost`: use Chrome or Firefox in development.
