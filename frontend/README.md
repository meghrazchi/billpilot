# BillPilot Frontend

Angular 19 application for workspace-aware financial operations.

## Stack

- Angular 19
- Angular Material + CDK
- Auth0 Angular SDK
- TanStack Query (Angular)
- Chart.js
- Vitest (unit tests)

## Key app areas

- Sign-in: `src/app/auth`
- Shared components and the design system: `src/app/shared`, `src/styles.scss`
- English and German texts: `src/app/i18n`
- Workspace onboarding and invitation acceptance: `src/app/workspaces`
- Domain modules: `dashboard`, `accounts`, `transactions`, `categories`, `budgets`, `recurring`, `receipts`, `reports`

## Local development

Install dependencies:

```bash
npm ci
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

## Adding a page

- Load it on demand in `app.routes.ts`, and use `OnPush` change detection.
- Build it from the components in `src/app/shared/ui` and the classes in `src/styles.scss` before adding new styles.
- Show loading, empty and error states with `app-query-state` and `app-empty-state`.
- Write texts in English with the `t` pipe and add the German version to `src/app/i18n/de.ts`. A test fails if one is missing.
