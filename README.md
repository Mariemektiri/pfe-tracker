# PFE Tracker

A web app that helps engineering students run their search for a final-year internship (*projet de fin d'études*, or PFE): applications, follow-ups, interviews and CV versions in one place.

**Live demo:** <https://pfe-tracker.vercel.app>

No sign-up and no password. Click **« Essayer la démo sans compte »** ("Try the demo without an account") on the home page. You get your own private workspace filled with fictional data, deleted after 24 hours.

> **Two versions.** This branch contains the current version, with a Spring Boot API. It is finished and tested, but not online yet: the live demo still runs the first version, whose backend was written in Next.js ([see its code](https://github.com/Mariemektiri/pfe-tracker/tree/1038408)). To try this one, [run it locally](#run-it-locally).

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

The diagram shows the architecture planned for production. Today, the API runs locally and in the automated tests.

```mermaid
flowchart TB
    browser["Browser"]

    subgraph next["Next.js on Vercel"]
        proxy["Proxy<br/>renews the session, sends visitors to the login page"]
        pages["Pages and Server Actions"]
        relay["Relay for /api/*<br/>calls made by the browser"]
    end

    subgraph api["Spring Boot API"]
        security["Security<br/>checks the session on each request"]
        services["Services<br/>business rules, queries filtered by owner"]
        jobs["Hourly jobs<br/>reminders and cleanup"]
    end

    db[("PostgreSQL on Neon")]
    claude["Claude API<br/>CV analysis"]
    mail["Resend (SMTP)<br/>emails"]

    browser --> proxy
    proxy --> pages --> security
    proxy --> relay --> security
    security --> services --> db
    jobs --> db
    jobs --> mail
    services --> claude
    services --> mail
```

The browser only talks to Next.js, which passes the requests and the session cookies on to the API. The cookies therefore belong to the site itself, and the API holds every secret: database, Google, emails and AI.

Next.js sends visitors who are not signed in to the login page, but the API makes the decisions: it checks the session on each request, and every query is filtered by owner. Asking for someone else's application returns a 404, as if it did not exist.

## Design choices

- **A separate API.** Next.js displays the pages, and Spring Boot holds all the rules and the only access to the database. Each side can be tested and updated on its own. *The cost:* a second service to host, and one more network call for each page.
- **Centralized security.** Sessions, access rights, input validation and rate limits are all in the API. Every route is private unless it is on a short public list, and tests read the list of routes in Spring, so a new one cannot be forgotten. *The cost:* the API reads the user in the database on each request, which makes signing out immediate on every device.
- **Asynchronous AI analysis.** Claude can take almost three minutes, too long for one web request. The API answers at once with a job, two background threads do the work, and the page asks for the status every 3 seconds. You can leave the page: the result appears in the application. *The cost:* a table of jobs, and a rule for those interrupted by a restart, which fail after 10 minutes without using up an attempt.

The other choices are explained in [DESIGN.md](docs/DESIGN.md).

## Tech stack

| Area | Tools |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, React Hook Form, Zod, dnd-kit |
| API | Spring Boot 4.1, Java 17, Spring Security, Hibernate, Bucket4j |
| Data | PostgreSQL, Flyway |
| Authentication | Email and password (bcrypt) or Google, with JWTs in `HttpOnly` cookies |
| External services | Claude API (AI analysis), Resend (emails) |
| Tests | JUnit and Testcontainers, Vitest, Playwright, Node.js test runner |
| CI and hosting | GitHub Actions, Docker. Vercel and Neon for the live demo |

## Run it locally

You need Node.js 22 (22.12 or later), JDK 17 or later, and Docker.

1. Clone the repository.

   ```bash
   git clone -b spring-boot-frontend https://github.com/Mariemektiri/pfe-tracker.git
   cd pfe-tracker
   ```

2. Start the database and the API, and keep this terminal open. The API creates the tables.

   ```bash
   cd backend
   docker compose up -d
   ./mvnw spring-boot:run -Dspring-boot.run.profiles=local
   ```

   In Windows PowerShell, the last line is `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=local"`.

3. In a second terminal, at the root of the project, start the site.

   ```bash
   npm install
   cp .env.example .env
   npm run dev
   ```

Open <http://localhost:3000>. The demo button works locally too, and the emails arrive in a fake mailbox on <http://localhost:8025>. Use Chrome or Firefox: Safari may refuse the session cookies on `http://localhost`.

Google sign-in and the AI analysis need keys, given to the API: see [backend/README.md](backend/README.md). Without them, the rest of the app still works.

### Tests

| Command | What it checks |
|---|---|
| `./mvnw verify`, in `backend` | The API: rules, access control, login, emails, AI analysis with a fake Claude. Needs Docker. |
| `npm test` | Form validation, dates and the API client. Nothing to start. |
| `npm run test:security` | Sign-in and data isolation between users, through the site. The API and the site must be running, the site on port 3000. |
| `npm run test:e2e` | Full journeys in a browser. The API must be running. Run `npm run build` first, and `npx playwright install chromium` the first time. |

The last two write to the database of the API, so never run them against production.

On every push, [GitHub Actions](.github/workflows/ci.yml) runs two jobs:

- **Backend:** the JUnit tests, with a real PostgreSQL started by Testcontainers.
- **Frontend:** linting, type checks, unit tests and the build. Then it builds the Docker image of the API and runs the last two commands against it.

## Documentation

- [DESIGN.md](docs/DESIGN.md): data model, pages, API routes and the reasons behind each choice
- [SECURITY.md](docs/SECURITY.md): each security measure, why it is there, and what is not covered
- [DEPLOYMENT.md](docs/DEPLOYMENT.md): how to deploy the API and the site, with every environment variable
- [backend/README.md](backend/README.md): the Spring Boot API, its routes and its layers
