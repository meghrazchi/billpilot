# Installation and Deployment Guide

Related docs:
- [README.md](README.md)
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [PERMISSIONS.md](PERMISSIONS.md)

## 1) Prerequisites

### Required
- Git
- Java 17+
- Node.js 22 with npm
- Docker + Docker Compose (recommended for backend + PostgreSQL)

### External services
- Auth0 tenant with SPA + API configuration
- Optional: Resend API key for invitations and notifications by email
- Optional: OpenAI API key for receipt extraction

## 2) Clone repository

```bash
git clone <your-repo-url>
cd billpilot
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

Set these in `.env` first:
- `AUTH0_ISSUER_URI`, with a trailing slash
- `AUTH0_CLIENT_ID`
- `AUTH0_AUDIENCE`, if yours is not `https://billpilot-api`
- `OPENAI_API_KEY`, only for receipt extraction
- `RESEND_API_KEY` and `RESEND_FROM_EMAIL`, only for invitations and notifications by email

If port 8080 or 5432 is already in use, set `SERVER_PORT` or `POSTGRES_PORT` to a free one. The frontend follows `SERVER_PORT` after a restart.

Uploaded receipts are kept in the `uploads` Docker volume. `docker compose down -v` deletes that volume and the database.

### 3.2 Backend (run app directly)

Use this when Postgres already exists outside Compose.

```bash
cd backend
cp .env.example .env
./gradlew bootRun
```

`bootRun` uses the `dev` profile, which fills in local defaults for the database, Auth0 and allowed origins. Values in `.env` override them. Set `DB_URL`, `DB_USERNAME` and `DB_PASSWORD` if your database is not `billpilot` on `localhost:5432`.

Converting iPhone photos (HEIC) outside Docker needs `sips` (included with macOS), `heif-convert` or `ffmpeg`.

### 3.3 Frontend

```bash
cd frontend
npm ci
npm start
```

Open:
- `http://localhost:4200`

Notes:
- The frontend forwards `/api/*` to the port set as `SERVER_PORT` in `backend/.env` (default 8080), see `frontend/proxy.conf.js`.
- Auth0 frontend settings are in `frontend/src/app/auth/auth0.config.ts`.

### 3.4 Local validation checklist

1. Auth0 login succeeds.
2. Workspaces page loads.
3. A new user is asked to create a workspace first.
4. Reports render data for at least one workspace.
5. Receipt upload and extraction works when `OPENAI_API_KEY` is set.

## 4) Backend environment variables

Docker Compose and `bootRun` read these from `backend/.env`. When you run the jar or image yourself, pass them as environment variables.

Outside the `dev` profile the app refuses to start without these: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `FRONTEND_BASE_URL`, `AUTH0_ISSUER_URI`, `AUTH0_AUDIENCE` and `AUTH0_CLIENT_ID`.

### Core
- `SERVER_PORT` (default `8080`)
- `FRONTEND_BASE_URL`: address of the web app, used in emails
- `CORS_ALLOWED_ORIGINS`: comma-separated origins that may call the API from a browser (default: `FRONTEND_BASE_URL`)
- `ATTACHMENTS_DIR`: where uploads are stored (`/data/uploads` in the image)
- `ATTACHMENTS_MAX_FILE_SIZE` (default `15MB`) and `ATTACHMENTS_MAX_REQUEST_SIZE` (default `16MB`): raise both together

### Database
- `POSTGRES_DB`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `POSTGRES_PORT`
- Optional overrides for direct app run: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`

### JPA + migrations
- `JPA_DDL_AUTO` (default `validate`)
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
- `AUTH0_ROLES_CLAIM` (optional)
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
2. Publish the contents of the `browser` folder inside `dist/` behind a web server.
3. Build and run backend image:
   ```bash
   cd backend
   docker build -t billpilot-backend:latest .
   ```
4. Run it with the required variables from section 4 and a volume mounted at `/data/uploads`. Without the volume, receipts are lost when the container is replaced.
5. Route `/api` traffic to the backend service.

Example Nginx mapping:

```nginx
location / {
  try_files $uri $uri/ /index.html;
}

location /api/ {
  proxy_pass http://127.0.0.1:8080/api/;
  client_max_body_size 16m;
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
6. Set `FRONTEND_BASE_URL`, `CORS_ALLOWED_ORIGINS` and a verified `RESEND_FROM_EMAIL`.
7. Mount persistent storage at `/data/uploads` and run a single instance. Uploads are stored on local disk, so instances cannot share them yet.

## 6) Auth0 production checklist

1. Frontend and backend audience must match exactly.
2. Deploy the post-login Action from [PERMISSIONS.md](PERMISSIONS.md) that adds the email claims.
3. Set the callback, logout and web origin URLs to your production address.

## 7) Operations recommendations

1. Keep `JPA_DDL_AUTO=validate`. Flyway makes every schema change.
2. Back up the database and the uploads together.
3. Keep secrets out of committed env files.
4. Add centralized logs and alerting.
5. Monitor `/health` and service-level probes.

## 8) Troubleshooting

### Frontend cannot reach backend
- Confirm the backend answers on `/health` at the `SERVER_PORT` from `backend/.env` (default 8080).
- Confirm frontend was started with `npm start` (proxy enabled).

### The backend stops at startup
- The log names the missing setting. See the required list in section 4.

### An invited person cannot accept
- Check that the post-login Action is deployed, then have them sign in again.
- Check that their Auth0 email address is verified and matches the invitation.
- Invitations expire after seven days. Send a new one.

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

### Emails not sent
- Check `RESEND_API_KEY`.
- In production, use a verified sender domain in `RESEND_FROM_EMAIL`.
- Notification emails are off until a person switches them on under **Profile**. That needs a verified email address in the token, so the post-login Action from [PERMISSIONS.md](PERMISSIONS.md) must be deployed.
