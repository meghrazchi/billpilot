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
- Example: frontend request to `/api/health` hits backend `/health`.
