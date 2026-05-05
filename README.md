# BillPilot

BillPilot is a workspace-first financial operations platform for teams that need accounts, transactions, budgets, recurring activity, receipt intake, and reporting in one system.

## Dashboard preview

![BillPilot financial overview dashboard](docs/images/financial-overview-dashboard.png)

This view shows the main operator workflow in one screen: balance and monthly KPI cards, a cash-flow trend chart, categorized spending progress, recent transactions, outstanding invoices, and upcoming bill alerts.

## Repository layout

- `backend/`: Spring Boot API (Kotlin, PostgreSQL, Auth0 resource server)
- `frontend/`: Angular 19 web app (Auth0 login, workspace onboarding, reporting UI)

## Product capabilities

- Workspace lifecycle: create workspaces, invite members, accept/revoke invitations, manage member roles
- Account operations: account CRUD, transfers, balance history
- Transaction operations: filtering, edits, bulk updates/deletes, category/account consistency checks
- Budgeting: monthly budgets and summaries
- Recurring rules: recurring transaction and invoice templates with execution history
- Reporting: overview, cashflow, budgets, invoices, risk, forecast, operations tabs
- Receipt flow: upload attachment, extract structured fields through OpenAI, confirm into a transaction

## Quick start

1. Backend and Postgres:
   ```bash
   cd backend
   cp .env.example .env
   docker compose up --build
   ```
2. Frontend:
   ```bash
   cd frontend
   npm install
   npm start
   ```
3. Open:
   - Frontend: `http://localhost:4200`
   - Backend health: `http://localhost:8080/health`

## Documentation

- [INSTALL.md](INSTALL.md): setup and deployment
- [ARCHITECTURE.md](ARCHITECTURE.md): modules, runtime flows, sequence diagrams
- [PERMISSIONS.md](PERMISSIONS.md): Auth0 setup and role/permission model
- [backend/README.md](backend/README.md): backend module guide
- [frontend/README.md](frontend/README.md): frontend module guide

## Stack

- Backend: Spring Boot 3.3, Kotlin 1.9, PostgreSQL 16, Flyway, Spring Security
- Frontend: Angular 19, Angular Material, TanStack Query, Chart.js, Vitest
- Integrations: Auth0, Resend, OpenAI
