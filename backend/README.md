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

- `com.billpilot.shared.security`: JWT validation, authorities mapping, security endpoints
- `com.billpilot.workspaces`: workspace lifecycle, invitations, membership roles
- `com.billpilot.accounts`: account and transfer logic
- `com.billpilot.transactions`: transaction CRUD and bulk operations
- `com.billpilot.categories`: category management and insights helpers
- `com.billpilot.budgets`: budget CRUD and summaries
- `com.billpilot.recurringpayments`: recurring rules and execution runs
- `com.billpilot.receipts`: attachments and extraction flow
- `com.billpilot.reports`: reporting endpoints and export
- `com.billpilot.dashboard`: dashboard summary endpoint
- `com.billpilot.health`: health endpoint

## Setup

```bash
cp .env.example .env
```

Key env variables:
- DB: `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`
- App: `SERVER_PORT`, `FRONTEND_BASE_URL`, `ATTACHMENTS_DIR`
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

When running directly, ensure `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` are set.

## Tests

```bash
./gradlew test
```

## Auth0 notes

- Auth0 roles are expected in `https://billpilot.com/roles`.
- API audience must match `AUTH0_AUDIENCE`.
- See [../PERMISSIONS.md](../PERMISSIONS.md) for role/permission configuration.

## Integration behavior

- If `RESEND_API_KEY` is not configured, invitation records are created but email send is skipped.
- Receipt extraction endpoints require `OPENAI_API_KEY` for extraction calls.
