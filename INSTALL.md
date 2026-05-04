# Installation and Deployment Guide

Related docs:
- [README.md](README.md)
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [PERMISSIONS.md](PERMISSIONS.md)

## 1) Prerequisites

### Required
- Git
- Java 17+
- Node.js 20+ with npm
- Docker + Docker Compose (recommended for backend + PostgreSQL)

### External services
- Auth0 tenant with SPA + API configuration
- Resend API key for invitation emails
- OpenAI API key for receipt extraction

## 2) Clone repository

```bash
git clone <your-repo-url>
cd pilot-bill
```

## 3) Local development

### 3.1 Backend (Docker Compose, recommended)

```bash
cd backend
cp .env.example .env
docker compose up --build
```

Validate:
- API health: `http://localhost:8080/health`
- Public API check: `http://localhost:8080/api/public`

Minimum `.env` values to update:
- `AUTH0_ISSUER_URI`
- `AUTH0_AUDIENCE`
- `AUTH0_CLIENT_ID`
- `AUTH0_DATABASE_CONNECTION`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `OPENAI_API_KEY` (required only for receipt extraction)

### 3.2 Backend (run app directly)

Use this when Postgres already exists outside Compose.

```bash
cd backend
cp .env.example .env
./gradlew bootRun
```

Set:
- `DB_URL`
- `DB_USERNAME`
- `DB_PASSWORD`

### 3.3 Frontend

```bash
cd frontend
npm install
npm start
```

Open:
- `http://localhost:4200`

Notes:
- Frontend proxies `/api/*` to `http://localhost:8080` via `frontend/proxy.conf.json`.
- Auth0 frontend settings are in `frontend/src/app/auth/auth0.config.ts`.

### 3.4 Local validation checklist

1. Auth0 login succeeds.
2. Workspaces page loads.
3. Protected routes redirect to onboarding when user has no workspace.
4. Reports render data for at least one workspace.
5. Receipt upload and extraction works when `OPENAI_API_KEY` is set.

## 4) Backend environment variables

Values are loaded from `backend/.env`.

### Core
- `SERVER_PORT` (default `8080`)
- `FRONTEND_BASE_URL`
- `ATTACHMENTS_DIR`

### Database
- `POSTGRES_DB`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `POSTGRES_PORT`
- Optional overrides for direct app run: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`

### JPA + migrations
- `JPA_DDL_AUTO`
- `FLYWAY_ENABLED`

### Connection pool
- `DB_POOL_MAX_SIZE`
- `DB_POOL_MIN_IDLE`
- `DB_POOL_IDLE_TIMEOUT_MS`
- `DB_POOL_CONNECTION_TIMEOUT_MS`
- `DB_POOL_MAX_LIFETIME_MS`

### Auth0
- `AUTH0_ISSUER_URI`
- `AUTH0_AUDIENCE`
- `AUTH0_ROLES_CLAIM`
- `AUTH0_CLIENT_ID`
- `AUTH0_DATABASE_CONNECTION`

### Integrations
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `OPENAI_API_KEY`
- `OPENAI_MODEL`
- `OPENAI_VISION_DETAIL`

## 5) Production deployment

### 5.1 Single host + reverse proxy

1. Build frontend:
   ```bash
   cd frontend
   npm ci
   npm run build
   ```
2. Publish static frontend build (`dist/...`) behind a web server.
3. Build and run backend image:
   ```bash
   cd backend
   docker build -t billpilot-backend:latest .
   ```
4. Route `/api` traffic to backend service.

Example Nginx mapping:

```nginx
location / {
  try_files $uri $uri/ /index.html;
}

location /api/ {
  proxy_pass http://127.0.0.1:8080/api/;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
}
```

### 5.2 Container platform + managed Postgres

1. Deploy backend as container service.
2. Deploy frontend static build to CDN/static host.
3. Inject backend env vars via secret manager.
4. Set `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` for managed Postgres.
5. Update Auth0 callback/logout/web-origin settings to production URLs.
6. Set `FRONTEND_BASE_URL` and verified `RESEND_FROM_EMAIL`.

## 6) Auth0 production checklist

1. Frontend and backend audience must match exactly.
2. Configure Auth0 roles claim to match `AUTH0_ROLES_CLAIM`.
3. Ensure RBAC is enabled and permissions are added to access tokens.
4. Verify roles/permissions against [PERMISSIONS.md](PERMISSIONS.md).

## 7) Operations recommendations

1. Use `JPA_DDL_AUTO=validate` in production.
2. Keep Flyway enabled and migrations versioned.
3. Keep secrets out of committed env files.
4. Add centralized logs and alerting.
5. Monitor `/health` and service-level probes.

## 8) Troubleshooting

### Frontend cannot reach backend
- Confirm backend is running on `http://localhost:8080`.
- Confirm frontend was started with `npm start` (proxy enabled).

### 401/403 on authenticated routes
- Check Auth0 issuer/audience/client values in frontend and backend.
- Confirm user has workspace membership.
- Confirm API calls include `X-Workspace-Id` where required.

### Reports are empty
- Check workspace selection and report filters.
- Confirm transaction/budget data exists for selected range.

### Receipt extraction fails
- Check `OPENAI_API_KEY`.
- Check backend logs for extraction or schema-parse errors.

### Invitation emails not sent
- Check `RESEND_API_KEY`.
- In production, use a verified sender domain in `RESEND_FROM_EMAIL`.
