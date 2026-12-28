<img src="frontend/public/brand/billpilot-logo.png" alt="" width="72" height="72">

# BillPilot

BillPilot is a workspace-based finance app for small teams. It keeps accounts, transactions, budgets, recurring payments, receipts, invoices and reports in one place, with every record scoped to a workspace.

![BillPilot financial overview dashboard](docs/images/financial-overview-dashboard.png)

> **Status:** in active development and not yet ready for production use. See [Known limitations](#known-limitations) and the [roadmap](docs/ROADMAP.md).

## Features

| Area | What you can do | API | UI |
| --- | --- | :-: | :-: |
| Workspaces | Create workspaces, invite and remove members, assign roles, hand over ownership | ✅ | ✅ |
| History | See who changed what and when, for money and members | ✅ | ✅ |
| Accounts | Manage accounts, transfer between them, view balance history | ✅ | ✅ |
| Transactions | Search, filter, add and edit, and update or delete in bulk | ✅ | ✅ |
| Categories | Manage income and expense categories, view usage insights | ✅ | ✅ |
| Budgets | Set monthly budgets per category and compare them with spending | ✅ | ✅ |
| Recurring rules | Generate transactions or invoices weekly, monthly or yearly | ✅ | ✅ |
| Receipts | Upload an image, extract its fields with OpenAI, review and save as a transaction | ✅ | ✅ |
| Notifications | Hear about budget limits, overdue invoices, upcoming bills and failed bookings, in the app and by email | ✅ | ✅ |
| Reports | Overview, spending, cash flow and invoices, with CSV export | ✅ | ✅ |
| Invoices | Create and edit invoices, record payments and book them on an account, note reminders | ✅ | ✅ |

The interface is available in English and German.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Angular 19, Angular Material, TanStack Query, Chart.js, Vitest |
| Backend | Kotlin 1.9, Spring Boot 3.3, Java 17, Spring Security, Spring Data JPA |
| Database | PostgreSQL 16, Flyway migrations |
| Integrations | Auth0 (sign-in), OpenAI (receipt extraction), Resend (invitations and notifications by email) |

## Architecture

The Angular app signs users in through Auth0, then calls the API with a JWT and an `X-Workspace-Id` header. The backend is a modular monolith with one package per feature. Services check workspace membership and role before touching workspace data.

```mermaid
flowchart LR
    User[Browser] --> Frontend[Angular app]
    Frontend -->|OIDC login| Auth0[Auth0]
    Frontend -->|JWT + X-Workspace-Id| API[Spring Boot API]
    API --> DB[(PostgreSQL)]
    API --> Storage[(Attachment storage)]
    API --> OpenAI[OpenAI]
    API --> Resend[Resend]
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for module maps and request flows.

## Getting started

### Prerequisites

- Docker with Docker Compose
- Node.js 22 and npm
- An Auth0 tenant with a single-page application and an API, set up as described in [PERMISSIONS.md](PERMISSIONS.md)
- Java 17, only if you run the backend or its tests outside Docker
- Optional: an OpenAI API key for receipt extraction, and a Resend API key for email

### 1. Clone and configure

```bash
git clone https://github.com/meghrazchi/billpilot.git
cd billpilot
cp backend/.env.example backend/.env
```

Set the `AUTH0_*` values in `backend/.env`, and add the Auth0 Action from [PERMISSIONS.md](PERMISSIONS.md), which invitations depend on. Then put the matching domain, client ID and audience in `frontend/src/app/auth/auth0.config.ts`. Both sides must use the same tenant and audience.

### 2. Start the backend and database

```bash
cd backend
docker compose up --build
```

Check that `http://localhost:8080/health` reports `UP`.

### 3. Start the frontend

In a second terminal:

```bash
cd frontend
npm ci
npm start
```

Open `http://localhost:4200`, sign in and create your first workspace. The dev server forwards `/api` requests to port 8080.

### Using receipt extraction

Set `OPENAI_API_KEY` in `backend/.env` and restart the backend. Receipt images are then sent to OpenAI to read their fields.

## Tests

```bash
cd backend && ./gradlew test
cd frontend && npm test
```

The backend tests start PostgreSQL in Docker, so Docker must be running. GitHub Actions runs both suites, the production build and the backend image build on every pull request.

## Project structure

```text
billpilot/
├── backend/            Kotlin and Spring Boot API
│   └── src/main/
│       ├── kotlin/com/billpilot/    One package per feature, plus shared/
│       └── resources/db/migration/  Flyway migrations
├── frontend/           Angular app
│   └── src/app/        One folder per feature, plus shared/
├── designs/            Early design drafts, no longer followed
└── docs/               Roadmap and images
```

## Known limitations

- Uploads are stored on local disk, so only one backend instance can run at a time.
- A monthly rule that starts on the 29th, 30th or 31st moves to an earlier day after a shorter month and stays there.
- History entries cannot be deleted, and they contain email addresses. There is no process yet for erasing personal data or limiting how long entries are kept.
- Emails are in English only. A sent notification stays as it was, even after the invoice is paid or the budget changes.
- Totals do not convert between currencies. Use one currency per workspace for meaningful dashboard and report figures.
- Invoices and reminders are recorded but not sent to customers, and there is no PDF yet.

See the [roadmap](docs/ROADMAP.md) for what comes next.

## Documentation

| Document | Contents |
| --- | --- |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Improvement plan, planned features and engineering standards |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System design, modules and request flows |
| [INSTALL.md](INSTALL.md) | Configuration, deployment and troubleshooting |
| [PERMISSIONS.md](PERMISSIONS.md) | Auth0 setup, roles and authorization |
| [backend/README.md](backend/README.md) | Backend development guide |
| [frontend/README.md](frontend/README.md) | Frontend development guide |
