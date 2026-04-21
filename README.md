# BillPilot Monorepo

This repository contains:
- `backend/` Spring Boot API (Kotlin)
- `frontend/` Angular app

## Backend
```bash
cd backend
cp .env.example .env
docker compose up --build
```

Backend health endpoint:
- http://localhost:8080/health

Backend local run without Docker:
```bash
cd backend
./gradlew bootRun
```

## Frontend
```bash
cd frontend
npm install
npm start
```

Frontend dev server:
- http://localhost:4200

## Notes
- Angular dev server is configured to proxy `/api/*` to backend `http://localhost:8080/*`.
- Example: frontend request to `/api/protected` hits backend `/api/protected`.
- Authentication uses Auth0 Universal Login. Configure frontend values in `frontend/src/app/auth/auth0.config.ts` and backend values in `backend/.env`.
- Auth0 roles and permissions are documented in `PERMISSIONS.md`.
- Workspace invitation emails use Resend. Configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL` in `backend/.env`.
