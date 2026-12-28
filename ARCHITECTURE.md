# BillPilot Architecture

This document describes the runtime topology, module boundaries, security model, and core request flows.

Related docs:
- [README.md](README.md)
- [INSTALL.md](INSTALL.md)
- [PERMISSIONS.md](PERMISSIONS.md)

## 1) Runtime Topology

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

The browser talks to the Angular app, which handles authentication through Auth0 and calls the API with a JWT plus the selected workspace header. The backend persists domain state in PostgreSQL and integrates with Resend, OpenAI, and attachment storage for invitations and receipt intake.

## 2) Backend Module Map

```mermaid
flowchart TB
    subgraph Backend["backend/src/main/kotlin/com/billpilot"]
      Security[shared]
      Workspaces[workspaces]
      Accounts[accounts]
      Categories[categories]
      Transactions[transactions]
      Budgets[budgets]
      Invoices[invoices]
      Recurring[recurringpayments]
      Receipts[receipts]
      Reports[reports]
      Dashboard[dashboard]
      Notifications[notifications]
      Health[health]
    end

    Security --> Workspaces
    Security --> Accounts
    Security --> Categories
    Security --> Transactions
    Security --> Budgets
    Security --> Invoices
    Security --> Recurring
    Security --> Receipts
    Security --> Reports
    Security --> Dashboard
    Security --> Notifications

    Accounts --> Transactions
    Categories --> Transactions
    Transactions --> Reports
    Budgets --> Reports
    Recurring --> Transactions
    Recurring --> Invoices
    Invoices --> Reports
    Receipts --> Transactions
    Budgets --> Notifications
    Invoices --> Notifications
    Recurring --> Notifications
```

### Backend responsibilities

- `shared`: JWT validation, workspace access checks, email, error handling
- `workspaces`: workspace lifecycle, invitations, and membership roles
- `accounts`: account CRUD, transfers, and balance history
- `transactions`: transaction CRUD, bulk operations, validation, and ledger updates
- `categories`: category management and category defaults
- `budgets`: monthly budgets and summaries
- `invoices`: invoices, payments and reminders; overdue is derived from the due date, never stored. A payment can create the income transaction that books it, and removing the payment removes that transaction. `InvoicePaymentGuard` stops such a transaction from being changed or deleted on its own
- `recurringpayments`: recurring rules and execution history; each rule runs in its own transaction, at most once per date
- `receipts`: attachment upload, image preprocessing, OpenAI extraction, confirmation flow
- `reports`: reporting views, insights, and CSV export
- `dashboard`: summary metrics for the main dashboard
- `audit`: the workspace history. `AuditRecorder` listens to Hibernate and writes an entry for every change to an entity that implements `Audited`, in the same transaction as the change. A database trigger refuses to change or delete entries. Changes without a signed-in person come from the scheduler. Tags on transactions are not recorded
- `notifications`: alerts about budgets, overdue invoices, upcoming bills and failed recurring rules
  - `AlertDetector` checks all workspaces every minute. Each event has a unique key in `alerts`, so it is announced once, even with several instances running. One statement writes the event and a notification for every member who wants it
  - A changed budget can warn again once it is no longer reached. An invoice can be overdue again after its due date changes
  - `NotificationMailer` puts everything new for a person into one email per workspace. Failed emails are tried five times, with the same idempotency key
  - Preferences belong to a person and apply to all their workspaces. Email is off by default and only goes to a verified address
- `health`: health endpoint for readiness checks

## 3) Frontend Structure

Each feature has its own folder in `frontend/src/app`, and every page is loaded on demand.

| Route | Page |
| --- | --- |
| `/dashboard` | Balance, income and spending, recent transactions, upcoming payments |
| `/transactions`, `/transactions/intake` | Transaction list with dialogs for editing, receipt scanning |
| `/accounts`, `/accounts/:accountId` | Accounts and transfers, balance history |
| `/invoices`, `/invoices/:invoiceId` | Invoices by status, one invoice with its payments |
| `/notifications` | Notifications of the current workspace; the bell in the top bar shows how many are new |
| `/budgets`, `/recurring`, `/categories` | Monthly budgets, recurring rules, categories |
| `/reports` | Overview, Spending, Cash flow and Invoices, with CSV export |
| `/workspaces`, `/workspaces/history` | Members and roles, history of changes |
| `/invitations/:invitationId` | Accepting an invitation |
| `/profile` | Name, language, password and notification settings |

These parts are shared by all pages:

- **Design system:** colours, spacing and common classes live in `src/styles.scss`. Reusable pieces such as page headers, empty states and charts live in `shared/ui`. The interface is black on white. Colour is kept for money, categories, charts and warnings.
- **Navigation:** `app.component` holds the top bar (a tab bar on phones), the tabs that group related pages (Planning, and the settings behind the avatar) and the one “Add transaction” button for the whole app.
- **Server data:** TanStack Query loads and caches it. A successful change refreshes every query, so totals on other pages stay correct.
- **Workspace header:** `workspaces/workspace.interceptor.ts` adds `X-Workspace-Id` to API requests. After a refusal (403) it loads the person's workspaces again, so a removal or a new role takes effect in an open app.
- **Forms:** dialogs extend `shared/form-dialog.ts`, which saves before closing. If the server refuses, the dialog stays open and keeps the input.
- **Translations:** the English text is the key, and German is in `i18n/de.ts`. A test fails when a translation is missing.

## 4) Security Boundary

- Only `/health` is public. `/api/**` requires a valid JWT.
- Workspace-scoped resources require `X-Workspace-Id`.
- Membership and role checks are enforced in the backend service layer.
- Access is decided by the role stored for each workspace member, not by Auth0 roles. See [PERMISSIONS.md](PERMISSIONS.md).
- Attachments are served only to workspace members, and their type is detected from the content.

## 5) Core Request Flows

### Auth and workspace selection

```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant A as Auth0
    participant B as Backend

    U->>F: Open protected route
    F->>A: Login redirect
    A-->>F: Access token
    F->>B: GET /api/workspaces
    B-->>F: Workspace memberships
    alt no workspace
      F-->>U: Ask to create a workspace
    else workspace exists
      F->>B: Domain request with X-Workspace-Id
      B-->>F: Domain response
      F-->>U: Render page
    end
```

### Receipt intake to transaction

```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant B as Backend
    participant S as Storage
    participant O as OpenAI

    U->>F: Upload receipt file
    F->>B: POST /api/receipts/attachments
    B->>S: Store file
    B-->>F: Attachment metadata

    F->>B: POST /api/receipts/extractions
    B->>S: Load stored file
    B->>O: Structured extraction request
    O-->>B: Extracted fields
    B-->>F: Receipt extraction response

    U->>F: Confirm fields
    F->>B: POST /api/receipts/extractions/{id}/confirm-transaction
    B->>B: Create transaction and ledger entries
    B-->>F: Transaction response
```

### Reporting

```mermaid
sequenceDiagram
    participant U as User
    participant F as Reports UI
    participant B as Reports API
    participant D as PostgreSQL

    U->>F: Change filters
    F->>B: GET /api/reports/insights
    B->>D: Query workspace data
    B->>B: Compute KPI, variance, risk, and forecast metrics
    B-->>F: Report response
    F-->>U: Render charts and tables
```

## 6) Deployment View

```mermaid
flowchart LR
    User[Browser]
    Static[Static Host / CDN]
    Proxy[Reverse Proxy]
    API[Spring Boot API]
    PG[(PostgreSQL)]
    External[Auth0 + Resend + OpenAI]

    User --> Static
    User --> Proxy
    Proxy --> API
    API --> PG
    API --> External
```

## 7) Operational Notes

- `CORS_ALLOWED_ORIGINS` lists the origins that may call the API from a browser.
- The Angular dev server proxies `/api` to `http://localhost:8080`.
- Flyway applies schema changes on startup.
- Receipt extraction requires `OPENAI_API_KEY`.
- Invitations and notifications are not emailed when `RESEND_API_KEY` is not configured.
- Hibernate only validates the schema (`JPA_DDL_AUTO=validate`).
- Uploads are stored on local disk, so run one backend instance with persistent storage.
