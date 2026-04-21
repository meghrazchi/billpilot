# BillPilot Backend

Tech stack:
- Spring Boot 3
- Kotlin
- PostgreSQL + HikariCP
- Gradle (Kotlin DSL)

## Package Structure (Feature-Based)
- `com.billpilot.health` for health-check endpoint
- `com.billpilot.users` for user management
- `com.billpilot.accounts` for financial accounts
- `com.billpilot.categories` for transaction categories
- `com.billpilot.transactions` for transaction operations
- `com.billpilot.invoices` for invoice workflows
- `com.billpilot.recurringpayments` for recurring billing rules
- `com.billpilot.reports` for monthly reports
- `com.billpilot.shared` for cross-cutting concerns (`config`, `security`, `tenancy`, `exception`)

## Prerequisites
- Docker
- Docker Compose

## Environment Variables
1. Create your env file:
```bash
cp .env.example .env
```
2. Adjust values in `.env` if needed.

Important variables:
- `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`
- `SERVER_PORT`
- `DB_POOL_MAX_SIZE`, `DB_POOL_MIN_IDLE`, `DB_POOL_IDLE_TIMEOUT_MS`, `DB_POOL_CONNECTION_TIMEOUT_MS`, `DB_POOL_MAX_LIFETIME_MS`

## Run with Docker Compose
```bash
docker compose up --build
```

App will be available at:
- http://localhost:8080/health

Expected response when DB is reachable:
```json
{"status":"UP","database":"UP"}
```

If DB is unavailable:
- HTTP status: `503`
- Response contains `"database":"DOWN"`

## Stop
```bash
docker compose down
```

## Run Locally with Gradle
```bash
./gradlew bootRun
```

## Test with Gradle
```bash
./gradlew test
```
