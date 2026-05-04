# BillPilot Architecture

This document describes runtime components, module boundaries, and core flows.

Related docs:
- [README.md](README.md)
- [INSTALL.md](INSTALL.md)
- [PERMISSIONS.md](PERMISSIONS.md)

## 1) Runtime topology

```mermaid
flowchart LR
    User[Browser]
    Frontend[Angular App]
    Auth0[Auth0]
    API[Spring Boot API]
    DB[(PostgreSQL)]
    Resend[Resend]
    OpenAI[OpenAI]
    Storage[(Attachment Storage)]

    User --> Frontend
    Frontend -->|OIDC| Auth0
    Frontend -->|JWT + X-Workspace-Id| API
    API --> DB
    API --> Resend
    API --> OpenAI
    API --> Storage
```

## 2) Backend module map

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

## 3) Frontend module map

```mermaid
flowchart TB
    subgraph Frontend["frontend/src/app"]
      Router[Routes + Guards]
      Auth[Auth0 + Role Guard]
      Workspaces[Workspaces + Onboarding Guard]
      Dashboard[Dashboard]
      Accounts[Accounts]
      Categories[Categories]
      Transactions[Transactions]
      Budgets[Budgets]
      Recurring[Recurring]
      Receipts[Receipts Intake]
      Reports[Reports Container + Tabs]
    end

    Router --> Auth
    Router --> Workspaces
    Router --> Dashboard
    Router --> Accounts
    Router --> Categories
    Router --> Transactions
    Router --> Budgets
    Router --> Recurring
    Router --> Receipts
    Router --> Reports
```

## 4) Security boundary

- `/health` and `/api/public/**` are open.
- `/api/**` requires JWT authentication.
- Workspace resources require `X-Workspace-Id` and backend membership checks.
- Business actions are mostly authorized at service layer by workspace role (`OWNER`, `ADMIN`, `MEMBER`, `VIEWER`) and resource ownership.

## 5) Sequence: auth + workspace guard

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

## 6) Sequence: receipt extraction to transaction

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
    B-->>F: attachment metadata + token URL

    F->>B: POST /api/receipts/extractions
    B->>S: Load stored file
    B->>O: Structured extraction request
    O-->>B: Extracted fields
    B-->>F: ReceiptExtractionResponse

    U->>F: Confirm fields
    F->>B: POST /api/receipts/extractions/{id}/confirm-transaction
    B->>B: Create transaction + ledger entries
    B-->>F: TransactionResponse
```

## 7) Sequence: reports insights

```mermaid
sequenceDiagram
    participant U as User
    participant F as Reports UI
    participant B as Reports API
    participant D as PostgreSQL

    U->>F: Change report filters
    F->>B: GET /api/reports/insights?from&to&accountId&categoryId&currency&member
    B->>D: Query transactions/budgets/recurring/workspace data
    B->>B: Compute KPI, variance, risk, forecast metrics
    B-->>F: ReportInsightsResponse
    F-->>U: Render charts/tables
```

## 8) Deployment view

```mermaid
flowchart LR
    User[Browser]
    Static[Static Host / CDN]
    Gateway[Reverse Proxy]
    API[Spring Boot]
    PG[(PostgreSQL)]
    External[Auth0 + Resend + OpenAI]

    User --> Static
    User --> Gateway
    Gateway --> API
    API --> PG
    API --> External
```

## 9) Notes

- Backend CORS allows `http://localhost:4200`, `http://127.0.0.1:4200`, and `http://127.0.0.1:4201`.
- Frontend local API access is expected through proxy (`/api` -> `http://localhost:8080`).
- Report export endpoint is `GET /api/reports/export.csv` with `report` query param.
