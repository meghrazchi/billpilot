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
      Security[shared.security]
      Workspaces[workspaces]
      Accounts[accounts]
      Categories[categories]
      Transactions[transactions]
      Budgets[budgets]
      Recurring[recurringpayments]
      Receipts[receipts]
      Reports[reports]
      Dashboard[dashboard]
      Health[health]
    end

    Security --> Workspaces
    Security --> Accounts
    Security --> Categories
    Security --> Transactions
    Security --> Budgets
    Security --> Recurring
    Security --> Receipts
    Security --> Reports
    Security --> Dashboard

    Accounts --> Transactions
    Categories --> Transactions
    Transactions --> Reports
    Budgets --> Reports
    Recurring --> Reports
    Receipts --> Transactions
```

### Backend responsibilities

- `shared.security`: JWT validation, authority mapping, security endpoints
- `workspaces`: workspace lifecycle, invitations, and membership roles
- `accounts`: account CRUD, transfers, and balance history
- `transactions`: transaction CRUD, bulk operations, validation, and ledger updates
- `categories`: category management and category defaults
- `budgets`: monthly budgets and summaries
- `recurringpayments`: recurring rules and execution history
- `receipts`: attachment upload, image preprocessing, OpenAI extraction, confirmation flow
- `reports`: reporting views, insights, and CSV export
- `dashboard`: summary metrics for the main dashboard
- `health`: health endpoint for readiness checks

## 3) Frontend Module Map

```mermaid
flowchart TB
    subgraph Frontend["frontend/src/app"]
      Router[Routes + Guards]
      Auth[Auth0 + Role Guard]
      Onboarding[Workspace Onboarding Guard]
      Home[Home]
      Dashboard[Dashboard]
      Profile[Profile]
      Workspaces[Workspaces]
      Accounts[Accounts]
      Categories[Categories]
      Transactions[Transactions]
      Budgets[Budgets]
      Recurring[Recurring]
      Receipts[Receipt Intake]
      Reports[Reports]
      Roles[Role Demo Pages]
      Unauthorized[Unauthorized]
    end

    Router --> Home
    Router --> Auth
    Router --> Onboarding
    Router --> Dashboard
    Router --> Profile
    Router --> Workspaces
    Router --> Accounts
    Router --> Categories
    Router --> Transactions
    Router --> Budgets
    Router --> Recurring
    Router --> Receipts
    Router --> Reports
    Router --> Roles
    Router --> Unauthorized
```

### Frontend route groups

- `dashboard`: KPI overview, charts, recent activity, and alerts
- `profile`: authenticated user profile
- `workspaces`: workspace selection, creation, and invitation acceptance
- `accounts`: account list and account detail views
- `categories`: category settings
- `transactions`: transaction list, edit page, and receipt intake review
- `budgets`: budget planning and monthly summaries
- `recurring`: recurring rules management
- `reports`: reporting dashboard with tabbed views
- `viewer`, `member`, `admin`, `owner`: role-specific example pages

## 4) Security Boundary

- `/health` and `/api/public/**` are public.
- `/api/**` requires a valid JWT.
- Workspace-scoped resources require `X-Workspace-Id`.
- Membership and role checks are enforced in the backend service layer.
- Roles are mapped from the Auth0 custom claim `https://billpilot.com/roles`.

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
      F-->>U: Redirect to /workspaces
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

- Backend CORS allows local frontend origins used during development.
- The Angular dev server proxies `/api` to `http://localhost:8080`.
- Flyway applies schema changes on startup.
- Receipt extraction requires `OPENAI_API_KEY`.
- Invitation email delivery is skipped when `RESEND_API_KEY` is not configured.
- Production should prefer `JPA_DDL_AUTO=validate` and managed Postgres.
