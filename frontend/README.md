# BillPilot Frontend

Angular 19 application for workspace-aware financial operations.

## Stack

- Angular 19
- Angular Material + CDK
- Auth0 Angular SDK
- TanStack Query (Angular)
- Chart.js / ng2-charts
- Vitest (unit tests)

## Key app areas

- Authentication and role handling: `src/app/auth`
- Workspace onboarding and invitation acceptance: `src/app/workspaces`
- Domain modules: `accounts`, `transactions`, `categories`, `budgets`, `recurring`, `receipts`, `reports`

## Local development

Install dependencies:

```bash
npm install
```

Run dev server (includes API proxy):

```bash
npm start
```

Open:
- `http://localhost:4200`

Proxy:
- `/api/*` -> `http://localhost:8080` (`proxy.conf.json`)

## Auth0 configuration

Update values in:
- `src/app/auth/auth0.config.ts`

Required values:
- `domain`
- `clientId`
- `audience`
- `rolesClaim`
- `databaseConnection`

## Build

```bash
npm run build
```

## Tests

Single run:

```bash
npm test
```

Watch mode:

```bash
npm run test:watch
```
