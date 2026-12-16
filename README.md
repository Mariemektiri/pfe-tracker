# PFE Tracker

A web app that helps engineering students run their search for a final-year internship (*projet de fin d'études*, or PFE): applications, follow-ups, interviews and CV versions in one place.

**Live app:** _link coming soon_ <!-- TODO: replace with the Vercel URL -->

**Demo account:** no sign-up and no password. Click **« Essayer la démo sans compte »** ("Try the demo without an account") on the home page. You get your own private workspace filled with fictional data, deleted after 24 hours.

The interface and the detailed documentation are in French.

## The problem

A PFE search means many applications running at the same time, each at a different stage. The information ends up spread across job sites, a mailbox, a spreadsheet and several CV files, and simple questions become hard to answer:

- Which companies have I not heard back from, and when should I follow up?
- What did this offer say, now that the page is gone?
- When is my next interview, and what did I plan to ask?
- Which version of my CV did I send to this company?
- Does this version of my CV match this offer?

## The solution

- **Kanban board**: six statuses, from *to apply* to *offer* or *rejected*, with drag and drop. The response rate and the number of interviews are calculated for you.
- **Follow-ups**: a date is suggested 7 days after you apply, late ones are highlighted, and a follow-up email is ready to copy. A daily email lists what is due and tomorrow's interviews, in your time zone.
- **Interviews**: date, type, location or video link, and preparation notes for each application.
- **The CV you sent**: each application keeps its own Overleaf link and the exact PDF you sent, and one page lists them all.
- **CV versions and AI analysis**: Claude compares a CV with an offer, lists the skills that are visible, hard to see or missing, suggests a title and profile, and proposes 5 likely interview questions. It is told never to invent experience, and the server flags any quote it cannot find in the CV.
- **Your data stays yours**: export it as JSON (the PDFs open from the CV page), or delete the account and all its data.

## Screenshots

Taken in the demo: every company, person and figure is fictional. The interface is in French.

![Home page with a preview of the board](docs/screenshots/home.png)

### Dashboard

What to do now comes first, then the statistics and the Kanban board. Yellow marks a follow-up that is due.

![To-do list, statistics and Kanban board](docs/screenshots/dashboard.png)

### Application details

![Application with its interviews and history](docs/screenshots/application.png)

### AI analysis of a CV

This sample was written by hand for the demo. It shows how an analysis is presented, not an actual AI answer.

![Skills found and missing for an offer](docs/screenshots/cv-analysis.png)

### On a phone

<img src="docs/screenshots/mobile.png" alt="Dashboard on a phone, with the menu at the bottom" width="300">

## Architecture

```mermaid
flowchart TB
    browser["Browser"]
    cron["Vercel Cron<br/>every hour"]

    subgraph app["Next.js on Vercel"]
        proxy["Proxy<br/>blocks visitors who are not signed in"]
        entry["Pages, Server Actions and API routes<br/>check the session, validate input with Zod"]
        reminders["Reminder route<br/>protected by a secret"]
        data["Data layer<br/>every user query is filtered by owner"]
    end

    db[("PostgreSQL on Neon")]
    claude["Claude API<br/>CV analysis"]
    resend["Resend<br/>emails"]

    browser --> proxy --> entry --> data
    cron --> reminders --> data
    data -->|Prisma| db
    entry --> claude
    entry --> resend
    reminders --> resend
```

A user's access is checked at three levels: the proxy, the page or route, and the database query itself. Asking for someone else's application returns a 404, as if it did not exist.

## Tech stack

| Area | Tools |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript |
| Interface | Tailwind CSS 4, React Hook Form, dnd-kit |
| Data | PostgreSQL, Prisma 7, Zod |
| Authentication | Auth.js: email and password (bcrypt), or Google |
| External services | Claude API (AI analysis), Resend (emails) |
| Tests | Vitest, Playwright, Node.js test runner |
| CI and hosting | GitHub Actions, Vercel, Neon |

## Run it locally

You need Node.js 22 (22.12 or later).

1. Clone the repository and install the dependencies.

   ```bash
   git clone https://github.com/Mariemektiri/pfe-tracker.git
   cd pfe-tracker
   npm install
   cp .env.example .env
   ```

2. Start a local PostgreSQL database, and keep this terminal open. You can skip this step if you already have a database.

   ```bash
   npx prisma dev -P 51217 --shadow-db-port 51218
   ```

3. Fill in `.env`:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL`, `DIRECT_URL` | The `postgres://` address shown in step 2, or your own database |
   | `SHADOW_DATABASE_URL` | The same address with port 51218. Leave it empty if you skipped step 2. |
   | `AUTH_SECRET` | A random value: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

   Google sign-in, emails and the AI analysis are optional. Without their keys, the rest of the app still works.

4. In a second terminal, create the tables and start the app.

   ```bash
   npm run db:deploy
   npm run dev
   ```

Open <http://localhost:3000>. The demo button works locally too.

### Tests

| Command | What it checks |
|---|---|
| `npm test` | Validation, statistics, access control and dates. No database needed. |
| `npm run test:security` | Sign-in and data isolation between users. The app must be running on port 3000. |
| `npm run test:e2e` | Full journeys in a browser. Run `npm run build` first, and `npx playwright install chromium` the first time. |

The last two write to the database in `DATABASE_URL`, so never run them against production. GitHub Actions runs all of them, plus linting, type checks and the build, on every push.

## Documentation

- [DESIGN.md](docs/DESIGN.md): data model, pages, API routes and the reasons behind each choice
- [SECURITY.md](docs/SECURITY.md): each security measure, why it is there, and what is not covered
- [DEPLOYMENT.md](docs/DEPLOYMENT.md): how to deploy on Vercel and Neon, with every environment variable
