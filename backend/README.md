# BillPilot Backend

Tech stack:
- Spring Boot 3
- Kotlin
- PostgreSQL + HikariCP
- Spring Security OAuth2 Resource Server
- Auth0 JWT authorization
- Resend transactional email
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
- `AUTH0_ISSUER_URI`, `AUTH0_AUDIENCE`, `AUTH0_ROLES_CLAIM`, `AUTH0_CLIENT_ID`, `AUTH0_DATABASE_CONNECTION`
- `FRONTEND_BASE_URL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`

## Auth0 Setup
1. Create an Auth0 Single Page Application for the Angular frontend.
2. Create an Auth0 API. Use its API Identifier as `AUTH0_AUDIENCE`.
3. Enable RBAC for the Auth0 API. If you want permissions in access tokens, enable "Add Permissions in the Access Token".
4. Create roles named `Owner`, `Admin`, `Member`, and `Viewer`.
5. Add permissions to the Auth0 API and assign permissions to roles. See `../PERMISSION.md`.
6. Add a post-login Auth0 Action that copies roles into a custom claim used by this app:

```js
exports.onExecutePostLogin = async (event, api) => {
  const namespace = 'https://billpilot.com';
  const roles = event.authorization?.roles || [];

  api.idToken.setCustomClaim(`${namespace}/roles`, roles);
  api.accessToken.setCustomClaim(`${namespace}/roles`, roles);
};
```

7. In the frontend Auth0 application settings, add local URLs:
- Allowed Callback URLs: `http://localhost:4200`, `http://127.0.0.1:4201`, `http://127.0.0.1:4202`
- Allowed Logout URLs: `http://localhost:4200`, `http://127.0.0.1:4201`, `http://127.0.0.1:4202`
- Allowed Web Origins: `http://localhost:4200`, `http://127.0.0.1:4201`, `http://127.0.0.1:4202`

The password change action uses Auth0's database password reset email flow and only applies to users in the configured database connection.

## Resend Setup
Workspace invitations are sent through Resend when `RESEND_API_KEY` is configured.

1. Create a Resend account.
2. Verify a sending domain in Resend for production.
3. Create a Resend API key.
4. Set these values in `backend/.env`:

```bash
FRONTEND_BASE_URL=http://localhost:4200
RESEND_API_KEY=re_your_api_key
RESEND_FROM_EMAIL=BillPilot <onboarding@your-domain.com>
```

For local testing before verifying a domain, Resend supports its onboarding sender for limited tests:

```bash
RESEND_FROM_EMAIL=BillPilot <onboarding@resend.dev>
```

If `RESEND_API_KEY` is empty or still set to the placeholder value, the backend logs a warning and skips sending email. Invitation records are still created.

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
