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
- `/api/*` -> the `SERVER_PORT` in `backend/.env`, default 8080 (`proxy.conf.js`)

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
- Keep one filled button per view. “Add transaction” in the top bar is it, so actions in a page header are outlined.
- Give a row's main link or button the class `row-title`, and the whole row becomes clickable.
- Show loading, empty and error states with `app-query-state` and `app-empty-state`.
- Write texts in English with the `t` pipe and add the German version to `src/app/i18n/de.ts`. A test fails if one is missing.
