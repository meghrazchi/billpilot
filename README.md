# BillPilot

BillPilot is a workspace-first financial operations platform for teams that need accounts, transactions, budgets, recurring activity, receipt intake, and reporting in one system.

## What It Does

BillPilot centralizes day-to-day finance operations into one workspace-scoped app:

- manage workspaces, members, invitations, and roles
- track accounts, transfers, and transaction history
- categorize and edit transactions with consistency checks
- define monthly budgets and inspect budget summaries
- automate recurring transactions and invoice templates
- ingest receipts, extract structured fields, and confirm them into transactions
- explore reporting views for overview, cashflow, budgets, invoices, risk, forecast, and operations

## Dashboard Preview

![BillPilot financial overview dashboard](docs/images/financial-overview-dashboard.png)

The dashboard combines KPI cards, cash-flow trends, spending breakdowns, recent transactions, outstanding invoices, and bill alerts in one operator view.

## Architecture

See [architecture.md](architecture.md) for the full system diagram, module boundaries, and request flows.

```mermaid
flowchart LR
    User[Browser]
    Frontend[Angular 19 App]
    Auth0[Auth0]
    API[Spring Boot API]
    DB[(PostgreSQL)]
    Resend[Resend]
    OpenAI[OpenAI]
    Storage[(Attachment Storage)]

    User --> Frontend
    Frontend -->|OIDC login| Auth0
    Frontend -->|JWT + X-Workspace-Id| API
    API --> DB
    API --> Resend
    API --> OpenAI
    API --> Storage
```

## Repository Layout

- `backend/`: Spring Boot API in Kotlin with PostgreSQL, Flyway, and Auth0 JWT validation
- `frontend/`: Angular 19 app with Auth0 login, workspace onboarding, and reporting UI
- `docs/images/`: product screenshots used in the documentation
- `architecture.md`: detailed runtime and module architecture
- `PERMISSIONS.md`: Auth0 roles, claims, and authorization model
- `INSTALL.md`: local setup and production deployment guidance

## Product Capabilities

- Workspace lifecycle: create workspaces, invite members, accept/revoke invitations, manage member roles
- Account operations: account CRUD, transfers, balance history
- Transaction operations: filtering, edits, bulk updates/deletes, category/account consistency checks
- Budgeting: monthly budgets and summaries
- Recurring rules: recurring transaction and invoice templates with execution history
- Reporting: overview, cashflow, budgets, invoices, risk, forecast, operations tabs
- Receipt flow: upload attachment, extract structured fields through OpenAI, confirm into a transaction

## Quick Start

### Backend

```bash
cd backend
cp .env.example .env
docker compose up --build
```

### Frontend

```bash
cd frontend
npm install
npm start
```

### Open The App

- Frontend: `http://localhost:4200`
- Backend health: `http://localhost:8080/health`

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): runtime topology, module map, and core flows
- [INSTALL.md](INSTALL.md): setup and deployment
- [PERMISSIONS.md](PERMISSIONS.md): Auth0 setup and role/permission model
- [backend/README.md](backend/README.md): backend module guide
- [frontend/README.md](frontend/README.md): frontend module guide

## Stack

- Backend: Spring Boot 3.3, Kotlin 1.9, Java 17, PostgreSQL, Flyway, Spring Security
- Frontend: Angular 19, Angular Material, TanStack Query, Chart.js, Vitest
- Integrations: Auth0, Resend, OpenAI

## Local Notes

- The frontend proxies `/api/*` to the backend during development.
- Workspace-scoped API calls require `X-Workspace-Id`.
- Receipt extraction needs `OPENAI_API_KEY`.
