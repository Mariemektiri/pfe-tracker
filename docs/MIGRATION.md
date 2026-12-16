# Moving the backend to Spring Boot

Plan for moving the PFE Tracker backend out of Next.js into a Java 17 Spring Boot API in `/backend`, while the Next.js frontend stays almost unchanged.

**Status, 16 December 2026:** phases 0 and 2 are done. The project in `/backend` starts, maps the existing tables and is tested, but has no API route yet. The live application still runs entirely on Next.js.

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
| 2 | Session | **Auth.js keeps the session and the cookie in Next.js.** Spring is an OAuth2 resource server: it validates a token and makes every authorization decision. See section 6. |
| 3 | AI analysis | **Asynchronous**: create a job, poll its status. See section 6. |
| 4 | Hosting | **Recommended: Fly.io in Frankfurt**, next to the Neon database. To be confirmed. See section 6. |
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
| `analyzeCvAction` | `applicationId`, `{cvVersionId, offerText}` | Today: `id` of the analysis. After phase 7: `id` of the job. Refused in the demo | **New** `POST /api/applications/{id}/analyses`, then `GET /api/analysis-jobs/{jobId}` |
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
| `deleteAccountAction` | `confirmation`: password, or e-mail for a Google account | 10 per 15 min, then signs out | **New** `DELETE /api/me` |

### Session and public actions (8)

| Action | Input | Output | Auth and limits | Spring endpoint |
|---|---|---|---|---|
| `logout` | None | None | Works even without a valid session. Signs out all devices | **New** `POST /internal/auth/logout` |
| `login` | Form: `email`, `password`, `callbackUrl` | `{error}` or redirect | Public. Login limits (section 5) | **New** `POST /internal/auth/login` |
| `register` | Form: `name`, `email`, `password`, `callbackUrl` | `{error}` or redirect | Public. 30 per hour per IP | **New** `POST /internal/auth/register` |
| `loginWithGoogle` | Form: `callbackUrl` | Redirect to Google | Public | **New** `POST /internal/auth/google`, called on return |
| `startDemo` | None | Redirect to `/dashboard`, or `/login?error=DemoUnavailable` | Public. 20 per hour per IP, 500 per 24 h in total | **New** `POST /internal/auth/demo` |
| `requestPasswordReset` | Form: `email` | `{sent: true}` or `{error}`. Same answer whether or not the account exists | Public. 20 per hour per IP, 3 per hour per e-mail | **New** `POST /internal/auth/password-reset-requests` |
| `resetPasswordAction` | Form: `token`, `password` | `{invalidLink: true}`, `{error}`, or redirect to `/login?reset=1` | Public, signed link | **New** `POST /internal/auth/password-resets` |
| `verifyEmailAction` | Form: `token` | `"verified"` or `"invalid"` | Public, signed link | **New** `POST /internal/auth/email-verifications` |

`/internal/*` is for the Next.js server only and must never be reachable through the public `/api/*` address.

### Data read directly by pages

These reads have no REST route today. Spring must provide them, or the pages cannot leave Prisma.

| Function | Returns | Proposed endpoint |
|---|---|---|
| `getSessionUser` | `{id, name, email}`, or null if the session was cut | `GET /internal/session` |
| `getUserSettings`, `getTimeZone`, `isDemoUser` | `email`, `emailVerified`, `emailReminders`, `timeZone`, `demoExpiresAt` | `GET /api/me` |
| `getAccountSummary` | `email`, `hasPassword`, number of applications and CVs | `GET /api/me/summary` |
| `getApplicationStats` | Totals, response rate, interviews obtained | `GET /api/me/stats` |
| `listUserInterviews` | `{upcoming, past}`, each with its application | `GET /api/interviews` |
| `getInterview` | Interview with its application | `GET /api/interviews/{id}` |
| `listSentCvs` | Applications that have a PDF or a CV link | `GET /api/sent-cvs` |
| `getCvAnalysis` | Analysis with its application and CV version | `GET /api/applications/{id}/analyses/{analysisId}` |
| `getRemaining`, `isAnalysisConfigured` | `remaining`, `resetAt`, `configured` | `GET /api/me/analysis-quota` |

`listApplications`, `getApplication`, `listCvVersions` and `getCvVersion` already match an existing route. `isGoogleConfigured` only reads an environment variable and stays in Next.js.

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
            pages and forms                  rules, security        same tables
            Server Actions, now thin         SQL, e-mails, AI
            Auth.js: cookie + Google
            /api/* forwarded to Spring
```

### What changes in the frontend

| Part | Change |
|---|---|
| Pages, components, forms | None, except six components that import enums from the Prisma client. They will import them from a new plain TypeScript file, as will `schemas.ts`, `application-status.ts` and `applications/actions.ts` |
| `src/lib/data/*` | Same function names, arguments and return values. The inside becomes an HTTP call, and ISO strings are turned back into `Date` objects |
| Server Actions | Same signatures. They call Spring, map the error, then call `revalidatePath` |
| `src/lib/schemas.ts`, `src/lib/dates.ts` | Stay, for the forms and for display |
| `/api/*` routes | Replaced by one catch-all route that forwards to Spring. `/api/auth/*` stays in Next.js |

**Why a forwarding route, and not a `rewrite` in `next.config.ts`?** The route must exchange the cookie for a token, which a `rewrite` cannot do.

### From the cookie to Spring: the token

The browser never sees this token. It only has the Auth.js cookie, which Spring never sees.

```text
1. Browser ──cookie──► Next.js   decrypts the cookie (Auth.js): user id + session version
2. Next.js                       signs a JWT valid for 60 seconds with its PRIVATE key
3. Next.js ──Authorization: Bearer <JWT>──► Spring
4. Spring                        checks the signature with the PUBLIC key, the date and the audience
5. Spring ──► PostgreSQL         same session version? demo account? → roles
6. Spring                        runs a query filtered by user id → data, or 404
```

Content of the token:

| Claim | Example | Use |
|---|---|---|
| `iss`, `aud` | `pfe-tracker-web`, `pfe-tracker-api` | Who issued it, and for which API |
| `sub` | `cmxqlsf4g0000k4utquho72q5` | User id. Absent in a call made before login |
| `sv` | `0` | Session version read from the cookie |
| `ip` | | Visitor's address, for rate limits |
| `iat`, `exp` | 60 seconds apart | A stolen token is soon useless |
| `scope` | `user` or `service` | `service` opens only the `/internal/auth/*` routes |

**How Spring validates it**

1. Spring Security's resource server reads the `Authorization` header and checks the RS256 signature, the expiry and the audience. This needs configuration, not code: `public-key-location`, `jws-algorithms` and `audiences` under `spring.security.oauth2.resourceserver.jwt`.
2. A small converter loads the user and compares `sv` with `User.sessionVersion`. If they differ (logout, password change, deleted account), the answer is 401. A JWT alone could not be cancelled; this check makes it possible.
3. The converter gives the **roles from the database, never from the token**. The app has no role today, so two are enough: `ROLE_DEMO` when `demoExpiresAt` is set, otherwise `ROLE_USER`. AI analysis and PDF upload require `ROLE_USER`.
4. **Ownership (IDOR)**: a role does not say who owns a row. Each repository method takes the user id from the token and filters by it. Another user's id gives 404, exactly like a missing one.

**Why two keys?** With a key pair, Spring can check tokens but not create them: a leak from Spring does not allow impersonation. The private key stays in Vercel. **Anyone who has it can act as any user**, so it must never appear in the browser or in logs. Replacing it means changing both servers, with a short interruption.

The forwarding route builds its requests itself: it drops identity, IP and cookie headers sent by the browser, and refuses `/internal/*`. CORS stays closed, since no browser calls Spring.

**Login.** Auth.js calls Spring, which checks the password and the limits and returns the user. For Google, Auth.js sends Google's signed ID token, which Spring **verifies itself** before finding or creating the account.

The cookie does not change, so **nobody is signed out** by the migration.

### AI analysis as a background job

An analysis can take up to 170 seconds. No request should stay open that long: a network cut loses the answer, and hosts cut long requests.

| Endpoint | Answer |
|---|---|
| `POST /api/applications/{id}/analyses` with `{cvVersionId, offerText}` | **202** `{id, status: "QUEUED"}` at once. 400, 404, 403 (demo) or 429 (limit) without creating a job |
| `GET /api/analysis-jobs/{jobId}` | 200 `{id, status, analysisId, error}`. `status`: `QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`. 404 for another user's job |

1. In one transaction, Spring runs the same checks as today in the same order (section 5), counts the attempt, saves the job and returns its id.
2. After the commit, a small thread pool (2 at a time) calls Claude, checks the extracts and saves the `CvAnalysis`.
3. The form asks for the status every 3 seconds. On success it opens the analysis page, which already exists. On failure it shows `error`, in French, as today.
4. If the user leaves the page, the job goes on. The analysis appears in the application, as today.

**New table `CvAnalysisJob`**, created by a Flyway migration in phase 7: `id`, `applicationId` (cascade), `cvVersionId`, `status`, `error`, `analysisId`, `createdAt`, `startedAt`, `finishedAt`. A partial unique index allows only one active job per application, so a double click does not pay twice.

**If Spring restarts during a job**, the job would stay `RUNNING` forever. Rule: a job unfinished after 5 minutes becomes `FAILED` and the attempt is given back. The rule is applied at startup, by the hourly cron call and when the status is read. A job is **never restarted automatically**, because each call is paid. No timer polls the database, which would keep Neon awake.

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

**Measured on the real project** (Docker, 1 CPU, 512 MB): the app uses **316 MB** after 300 requests, and takes **about 50 seconds to start** on this machine. So 512 MB is enough for now, but a host that sleeps would make the first visitor wait more than a minute. It must stay on.

**Recommendation: Fly.io, Frankfurt, one 512 MB machine always on** (`auto_stop_machines = "off"`).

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

### Phase 3: Deployment, security and first module (CV versions)

- Create the Fly.io service, with a `Dockerfile` and two database roles: one for Flyway, and one for the app that cannot change tables.
- Make Flyway the owner of the schema (section 8). It comes this early because phase 7 needs a new table.
- Add the token: signature in Next.js, resource server, `sessionVersion` check and roles in Spring, forwarding route, HTTP client in `src/lib/data`.
- Add the controllers, services and error handler for CV versions: the smallest module, with the fewest rules.
- Measure page times against the current version.

**Done when:** contract and access-control tests pass through Spring, and the added delay is acceptable. **If it is not, stop here:** little has been spent.

### Phase 4: Applications, interviews, sent CVs, statistics

- Migrate them together, because an interview can change an application's status.
- Port the rate-limit table first: PDF uploads use it.
- Port the tests for dates, statistics and access control to JUnit.

**Done when:** contract tests and Playwright pass with this group on Spring.

### Phase 5: Settings and account

- Migrate settings, time zone, summary, export and account deletion. Deletion needs the bcrypt check, so test it here with real hashes.
- Leave `resendVerificationAction` for phase 6, with the other e-mails.

**Done when:** an export made by Spring equals an export made by the old code for the same account, except `exportedAt`.

### Phase 6: Login, registration, e-mail links, demo

- Port login, registration, signed links, their e-mails, Google and the demo data.
- Reuse `AUTH_SECRET` and the exact signature format, so links already sent still work and going back stays possible.
- Remove the Prisma adapter from Auth.js.

**Done when:** accounts created by the old code can log in through Spring, and the reverse.

### Phase 7: AI analysis, as a background job

- Add the `CvAnalysisJob` table, the two endpoints and the thread pool described in section 6.
- Use Anthropic's official Java SDK (`com.anthropic:anthropic-java`), which supports JSON output from a Java class.
- Keep the system prompt identical, and port the extract check with its unit tests.
- Change the analysis form so that it polls.

**Done when:** one analysis works with a real key; each failure gives the attempt back or counts it as today; a job interrupted by a restart ends as `FAILED` with the attempt given back.

### Phase 8: Reminders

- Keep the Vercel cron jobs and their address: the forwarding route passes the `Authorization` header for this path only. An `@Scheduled` task in Spring would run once per instance, and not at all if the host puts the app to sleep.
- Keep the same idempotency key, so a switch in the middle of an hour cannot send twice.

**Done when:** for the same data and time, old and new code produce the same list of reminders.

### Phase 9: Clean up

- Remove Prisma and its migrations (and `SchemaTest`, which reads them), `bcryptjs`, the Anthropic and Resend packages, unused code and unused Vercel variables.
- Update the README, `DESIGN.md`, `SECURITY.md` and `DEPLOYMENT.md`.

### Where the variables go

| Variable | Next.js | Spring |
|---|---|---|
| `AUTH_SECRET` | Yes, cookie | Yes, e-mail links and rate-limit keys |
| `AUTH_GOOGLE_ID` | Yes | Yes, to verify Google's token |
| `AUTH_GOOGLE_SECRET` | Yes | No |
| `DATABASE_URL`, `DIRECT_URL` | Removed in phase 9 | Yes, as `DATABASE_JDBC_URL`, `DATABASE_USERNAME` and `DATABASE_PASSWORD`, with the **direct** address: Spring has its own small pool |
| `ANTHROPIC_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL`, `CRON_SECRET` | Removed in phase 9 | Yes |
| New: Spring address | Yes | No |
| New: token **private** key | Yes | No |
| New: token **public** key | No | Yes |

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
| `PATCH {}` | Changes `updatedAt` (observed), which is the default sort order | Hibernate writes nothing if nothing changed. **Handled** by `touch()`, to call in each update service |
| Absent, `null` or `""` in a `PATCH` | Three different meanings | A simple Java object cannot tell absent from `null`. **Handled** with `Optional` fields |
| Unknown body field | 400 | Often ignored. **Handled**: refused, like a number sent for a text |
| Hour that exists twice when clocks go back, `2026-10-25T02:30` in Paris | Second one, `01:30Z` (checked) | First one, `00:30Z` (checked). Needs the "later offset" option |
| Time zone names | Accepts `europe/paris` and `EST` (checked) | Both refused by `ZoneId.of` (checked with Java 25) |
| Text length | Counted as JavaScript does, in UTF-16 units | `String.length()` is the same, but passwords are limited in **bytes** |
| Text comparison of CV extracts | Unicode-aware regular expressions | Java needs its Unicode options turned on |

Our own French messages must stay identical, because the UI shows some of them. The English messages generated by Zod (`Invalid input: expected string…`) are not worth copying: keep the code `INVALID_INPUT` and the field names.

### Security

| Risk | Prevention |
|---|---|
| The Spring address is public on the internet | Refuse every request without a valid token, except the health check (already the case) |
| The token's private key leaks | Keep it only in Vercel, marked as secret. Replace both keys at the first doubt |
| A role is checked but not the owner | Both are needed. The repositories have no method without `userId` for user data |
| Wrong visitor IP: all visitors share the Next.js server's IP, and one attacker blocks every login | Send the IP inside the signed token, and test the limits with two addresses |
| Existing passwords stop working | Current Spring Security accepts `$2b$` hashes, but defaults to cost 10 and `$2a$`: set `$2b$` and cost 12. Test real hashes, with accents too |
| Passwords over 72 bytes | Current Spring Security refuses to **hash** them but still **checks** them. Keep validating before hashing |
| Secrets in two places | Replace the keys that leave Next.js once phase 9 is done |

### Operations

| Risk | Prevention |
|---|---|
| Slower pages: each read gains a network hop | Same region, parallel calls, and the go/no-go measure of phase 3 |
| Spring restarts: about 50 seconds without API | A host without sleep, releases at quiet hours, a clear error message |
| An analysis is interrupted by a restart | The 5-minute rule: the job fails and the attempt is given back |
| The free usage of Fly.io is exceeded | The whole month is billed. Check usage during the first month |
| A write times out but was saved | Never retry a `POST` automatically. The current message "not saved" could then be wrong |
| Connections to Neon: pool too large, or cut when the database sleeps | A small pool, tested after a sleep. Check that health checks do not keep the database awake and use up the plan |
| Frontend and backend released separately | Spring first, with additions only; then Next.js; removals last |
| Two codebases to maintain | Validation rules exist twice (Zod and Java): test both with the same examples |

## 10. Not verified

- The real delay between Vercel, Fly.io and Neon, and the exact Fly.io price for 512 MB in Frankfurt.
- Fly.io, the two database roles and the token: designed here, not built yet.
- Claude, Resend and Google with real keys: they have not been tested in the **current** version either. Test them before migrating, or a failure could come from either side.
- How Auth.js behaves without its Prisma adapter for Google accounts, especially the error shown when a password account already uses the same e-mail. To be checked at the start of phase 6.
- Whether Prisma's search treats `%` and `_` as ordinary characters. The contract test must record today's behaviour.
