# BillPilot Roadmap

This plan covers what to fix, what to strengthen and which features to add, in that order. It is based on a review of commit `67dce2a` on 2026-12-27, and shows progress since then.

## Summary

The overall architecture is sound and should stay: a modular monolith organised by feature, a relational database with versioned migrations, and stateless JWT authentication. BillPilot does not need microservices.

The confirmed defects are fixed, and every page has been redesigned on one small design system. Next comes the rest of the safety net, then new features.

| Phase | Goal | Status |
| --- | --- | --- |
| [0. Fix](#phase-0-fix-confirmed-defects) | Correct data, closed security holes, a working build | Done |
| [1. Safety net](#phase-1-build-a-safety-net) | Changes are checked automatically | Mostly done: static checks, scanning and end-to-end tests in CI are left |
| [2. Foundations](#phase-2-strengthen-the-architecture) | The codebase can absorb new features | Frontend mostly done, backend not started |
| [3. Features](#phase-3-add-features) | New value for users | Started: invoice screens (3.1) and member management (3.2) are done |

Features state what they depend on.

Sizes are relative: **S** is a contained change, **M** touches several files or one module, **L** spans modules or needs design work.

## Phase 0: Fix confirmed defects

Done. "Test" means an automated test guards the fix. "Checked" means it was verified by hand or by the build.

| # | What changed | Evidence |
| --- | --- | --- |
| 0.1 | A recurring rule creates one record per scheduled date, even with several instances running | Test |
| 0.2 | A failed "Run now" is recorded and explained to the user | Test |
| 0.3 | Simultaneous changes to an account all reach its balance | Test |
| 0.4 | Overdue is derived from the due date, so filters agree with the status shown | Test |
| 0.5 | An account's currency is fixed once it has transactions | Test |
| 0.6 | Only owners grant or remove the owner role, and one owner always remains | Test |
| 0.7 | Accepting an invitation needs a verified email claim, and invitations expire after 7 days | Test |
| 0.8 | Only images are accepted, detected by content | Test |
| 0.9 | Receipt images are served only to workspace members | Test |
| 0.10 | Development defaults live in a `dev` profile, and the app stops if a required setting is missing | Test for the debug endpoint, otherwise code review |
| 0.11 | Emails escape user text, and database errors are no longer returned to clients | Code review |
| 0.12 | The production build passes: the first download is 999 kB, down from 1.91 MB | Checked, CI |
| 0.13 | The schema passes validation, which is now the default | Test |
| 0.14 | Compose passes all settings and keeps uploads, and the image converts HEIC photos | Checked, CI builds the image |
| 0.15 | Uploads up to 15 MB are accepted, and the limit is shown | Checked |
| 0.16 | Allowed web origins come from configuration | Test |

**Before using an existing database:** look for duplicates left by 0.1, which show up as several successful rows in `recurring_rule_runs` for one rule within a short period. Delete duplicate transactions through the application so that balances are corrected too.

**Still open:** a monthly rule that starts on the 29th, 30th or 31st moves to an earlier day after a shorter month and stays there. Store the intended day with the rule. (S)

## Phase 1: Build a safety net

1. **Done: test against real PostgreSQL.** Testcontainers runs the Flyway migrations and validates the schema.
2. **Done: cover the rules that protect money and access.** Tests cover the ledger, recurring runs, invoice payments and owner rules. `EndpointAccessTest` finds every workspace endpoint by itself and checks that viewers cannot change anything and that people from other workspaces are refused, so new endpoints are included automatically.
3. **Mostly done: CI with GitHub Actions.** Each pull request runs both test suites, the production build and the image build. Still to do: make these checks required for merging in the repository settings.
4. **Add static checks (S).** Use ktlint and detekt for Kotlin, and ESLint with angular-eslint and Prettier for the frontend.
5. **Automate dependency and secret scanning (S).** Enable Dependabot or Renovate, plus GitHub secret scanning.
6. **Add end-to-end tests (M).** Use Playwright for a few critical journeys: create a workspace, add a transaction and see the balance change, and confirm a receipt.

## Phase 2: Strengthen the architecture

### Upgrade unsupported dependencies

Support dates are from [endoflife.date](https://endoflife.date) on 2026-12-27. Check them again before starting.

| Dependency | Now | Free support ended | Target |
| --- | --- | --- | --- |
| Spring Boot | 3.3 | 2025-06-30 | 3.5 as a stepping stone, then 4.2 |
| Angular | 19 | 2026-05-19 | 22, one major version at a time |
| Kotlin | 1.9 | Not checked | The 2.x version supported by the chosen Spring Boot release |
| Node.js | Not pinned | 20 ended 2026-04-30 | A supported LTS that the Angular version accepts, pinned in `package.json` |

`npm audit` also reports 11 vulnerable runtime packages (7 high, 4 moderate), nearly all of them Angular packages. Do the upgrades after Phase 1 so the tests can catch regressions.

### Backend

| Change | Why | Size |
| --- | --- | :-: |
| **Enforce module boundaries** with Spring Modulith or ArchUnit. Modules call each other through services, never through another module's repositories. | `invoices` and `recurringpayments` depend on each other, as do `shared` and `workspaces`. Reports, dashboard and receipts reach into other modules' tables. | M |
| **Break the invoice and recurring cycle.** `recurringpayments` calls `invoices`, and `invoices` keeps only a rule ID. | Removes the clearest circular dependency | S |
| **Introduce `Money` and `CurrencyCode` types.** | Rounding and currency checks are copied across several services | M |
| **Filter and total reports in SQL.** | Reports and the dashboard load every transaction in the workspace, then filter in memory, so they slow down as data grows | M |
| **Move slow external calls out of database transactions**, with timeouts and limited retries. Send email after commit through an outbox table. | OpenAI and Resend calls currently hold a database connection while waiting | M |
| **Put file storage behind an interface**, with local and S3-compatible versions. | Local disk prevents running more than one instance | M |
| **Standardise the API.** Use Problem Details for errors, publish an OpenAPI description, paginate every list and accept idempotency keys when creating financial records. | Gives clients one predictable contract and makes retries safe | M |
| **Add observability.** Use Actuator health and metrics, structured logs and a request ID. | Failures such as 0.1 should raise an alert | S |

### Frontend

| Change | Why | Size |
| --- | --- | :-: |
| **Generate API types from OpenAPI.** | Handwritten models can drift from the backend | S |
| **Move Auth0 settings into environment configuration.** | The development tenant is compiled into the app | S |

Done: small components with `OnPush`, pages loaded on demand, one interceptor for the workspace header, translation keys instead of the page translator, and no role demo pages.

### One permission model

Done: Auth0 provides identity only, and workspace roles decide access. See [PERMISSIONS.md](../PERMISSIONS.md). The API still reads Auth0 roles for the profile endpoint; remove that when nothing depends on it.

## Phase 3: Add features

Features are ordered by value against effort, favouring work the codebase already half supports.

| # | Feature | Size | Depends on |
| --- | --- | :-: | --- |
| 3.1 | Invoice screens (done) | M | 0.4, Phase 1 |
| 3.2 | Member management and audit log | M | 0.6, 0.7 |
| 3.3 | Notifications and budget alerts | M | Outbox |
| 3.4 | Transaction import from CSV | M | Idempotency keys |
| 3.5 | Customers, invoice PDFs and email | L | 3.1, outbox, file storage |
| 3.6 | Multi-currency reporting | L | `Money` type, SQL reports |
| 3.7 | Bank connections | L | 3.4, 3.6 |

### 3.1 Invoice screens

Done: a list with search and views by status, a page for each invoice, a form to create and edit, and payments that are booked on an account together with their income transaction.

- **Decided differently:** scanned invoices are not turned into invoices here. A scanned invoice is usually a bill you have to pay, while these invoices are what customers owe you. Scans stay expenses.
- **API changes:** `GET /api/invoices` now returns pages, and `GET /api/invoices/summary` returns one entry per currency.

### 3.2 Member management and audit log

Done: admins can remove members, anyone can leave, owners can hand over ownership, and a history shows who changed what and when. Each entry is written in the same transaction as its change and cannot be edited.

- **Left open:** decide how long entries are kept and how a person's email address is erased on request. Tag changes on transactions are not recorded.

### 3.3 Notifications and budget alerts

- **Build:** in-app and email alerts for budget thresholds, overdue invoices, upcoming bills and failed recurring rules, with personal preferences.
- **Design point:** budgets already store an alert threshold. Record each alert sent so that crossing a threshold notifies people once.
- **Done when:** each event sends one alert through the channels a person chose.

### 3.4 Transaction import from CSV

- **Build:** upload, map columns, preview, fix errors and confirm. Save column mappings for each bank.
- **Design point:** create a fingerprint for each row to flag likely duplicates, and give each import an ID so it can be undone as a whole.
- **Done when:** importing the same file twice creates no duplicates, and undoing an import restores the balances.

### 3.5 Customers, invoice PDFs and email

- **Build:** customer records, invoice line items with tax, sequential invoice numbers, PDF files, and reminders that are actually sent.
- **Design point:** migrate existing `customer_name` values into customer records. Lock an invoice after it is sent and correct it with a credit note. Check legal invoice requirements for each country you support.
- **Done when:** a customer receives a numbered PDF invoice, and its delivery and reminders are visible in the app.

### 3.6 Multi-currency reporting

- **Build:** a base currency for each workspace, stored daily exchange rates, transfers between currencies and converted reports.
- **Design point:** keep the original amount and the rate used, so that past reports never change when rates do.
- **Done when:** totals are shown in the base currency and can be traced back to the original amounts.

### 3.7 Bank connections

- **Build:** read-only account connections through an aggregator, automatic imports and matching against existing transactions.
- **Design point:** reuse the import pipeline from 3.4. Before starting, compare provider coverage, cost and regulatory obligations.
- **Done when:** new bank transactions arrive for review without duplicates, and users can disconnect at any time.

## Engineering standards

### Principles

- **Money is exact.** Use decimal types, store the currency with every amount, and change balances only through the ledger.
- **Workspaces are isolated.** Every query on workspace data filters by workspace, and a test proves it.
- **The server decides.** The interface may hide an action, but the API always checks permission.
- **Modules own their data.** Other modules go through the owning module's service.
- **Migrations only move forward.** Never edit one that has been applied.
- **Record significant decisions** as short documents in `docs/adr/`.

### Definition of done

A feature is complete when:

- [ ] Business rules have unit tests, and endpoints have tests against PostgreSQL
- [ ] Tests cover each role and access from another workspace
- [ ] Schema changes are in a Flyway migration and pass validation
- [ ] Creating or retrying a financial record cannot duplicate it
- [ ] The interface handles loading, empty and error states, works by keyboard and is translated into English and German
- [ ] Failures are logged without personal or financial data
- [ ] The production build passes within its size limits
- [ ] Documentation matches the new behaviour

## Decisions needed

| Decision | Recommendation | Needed before |
| --- | --- | --- |
| Where will the app be hosted? | Any container host with managed PostgreSQL and S3-compatible storage | File storage work |
| Which countries will invoices support? | Start with one | 3.5 |
| Is bank connection worth its cost? | Decide after seeing how much CSV import is used | 3.7 |
