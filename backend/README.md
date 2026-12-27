# BillPilot Backend

Spring Boot API for workspace-scoped financial operations.

## Stack

- Spring Boot 3.3
- Kotlin 1.9
- PostgreSQL + HikariCP
- Flyway migrations
- Spring Security OAuth2 resource server (Auth0 JWT)
- Resend (invitations)
- OpenAI (receipt extraction)

## Package structure

- `com.billpilot.shared`: JWT validation, workspace access checks, email and error handling
- `com.billpilot.workspaces`: workspace lifecycle, invitations, membership roles
- `com.billpilot.accounts`: account and transfer logic
- `com.billpilot.transactions`: transaction CRUD and bulk operations
- `com.billpilot.categories`: category management and insights helpers
- `com.billpilot.budgets`: budget CRUD and summaries
- `com.billpilot.invoices`: invoices, payments and reminders
- `com.billpilot.recurringpayments`: recurring rules and execution runs
- `com.billpilot.receipts`: private attachments, HEIC conversion and extraction flow
- `com.billpilot.reports`: reporting endpoints and export
- `com.billpilot.dashboard`: dashboard summary endpoint
- `com.billpilot.health`: health endpoint

## Setup

```bash
cp .env.example .env
```

Key env variables:
- DB: `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`
- App: `SERVER_PORT`, `FRONTEND_BASE_URL`, `CORS_ALLOWED_ORIGINS`, `ATTACHMENTS_DIR`, `ATTACHMENTS_MAX_FILE_SIZE`
- Auth0: `AUTH0_ISSUER_URI`, `AUTH0_AUDIENCE`, `AUTH0_ROLES_CLAIM`, `AUTH0_CLIENT_ID`, `AUTH0_DATABASE_CONNECTION`
- Integrations: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_VISION_DETAIL`

## Run

### Docker Compose

```bash
docker compose up --build
```

Health:
- `http://localhost:8080/health`

### Gradle (direct)

```bash
./gradlew bootRun
```

This uses the `dev` profile, which supplies local defaults. Other ways of starting the app need every required setting; see [INSTALL.md](../INSTALL.md).

## Tests

```bash
./gradlew test
```

The tests start PostgreSQL 16 in Docker through Testcontainers and apply the real migrations, so Docker must be running.

## Auth0 notes

- Access tokens need the `https://billpilot.com/email` and `https://billpilot.com/email_verified` claims, or invitations cannot be accepted.
- API audience must match `AUTH0_AUDIENCE`.
- See [../PERMISSIONS.md](../PERMISSIONS.md) for the setup and the workspace roles.

## Integration behavior

- If `RESEND_API_KEY` is not configured, invitation records are created but email send is skipped.
- Receipt extraction endpoints require `OPENAI_API_KEY` for extraction calls.
