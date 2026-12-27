# BillPilot Roadmap

This plan covers what to fix, what to strengthen and which features to add, in that order. It is based on a review of commit `67dce2a` on 2026-12-27.

## Summary

The overall architecture is sound and should stay: a modular monolith organised by feature, a relational database with versioned migrations, and stateless JWT authentication. BillPilot does not need microservices.

It is not ready for new features yet. The review confirmed defects that corrupt balances and let users gain access they should not have, and the current tests cannot detect them.

| Phase | Goal | Finished when |
| --- | --- | --- |
| [0. Fix](#phase-0-fix-confirmed-defects) | Correct data, closed security holes, a working build | Every defect has a fix and a regression test |
| [1. Safety net](#phase-1-build-a-safety-net) | Changes are checked automatically | CI blocks a merge on any failing check |
| [2. Foundations](#phase-2-strengthen-the-architecture) | The codebase can absorb new features | Module rules are enforced and dependencies are supported |
| [3. Features](#phase-3-add-features) | New value for users | Each feature meets the [definition of done](#definition-of-done) |

Phase 0 comes first. The first two items of Phase 1 can run alongside it, because the fixes need real database tests. Invoice screens (3.1) can start once Phase 1 is done; other features state what they depend on.

Sizes are relative: **S** is a contained change, **M** touches several files or one module, **L** spans modules or needs design work.

## Phase 0: Fix confirmed defects

"Reproduced" means a test against PostgreSQL 16 with the project's migrations, or a clean build, showed the problem. "Code review" means it was found by reading the code and not run.

### Data integrity

| # | Problem | Evidence | Fix | Size |
| --- | --- | --- | --- | :-: |
| 0.1 | **A due recurring rule runs again on every scheduler tick, every 60 seconds by default.** Each run creates another transaction or invoice. `runDueRules` calls `runRule` on the same object, which bypasses `@Transactional`, so the new `nextRunAt` is never saved. | Reproduced: 3 ticks created 3 transactions and moved the balance from 100 to 70 | Move execution to a separate bean with one transaction per rule. Lock due rules with `FOR UPDATE SKIP LOCKED`. Add a unique key on rule and scheduled date so a repeat cannot create a duplicate. | M |
| 0.2 | **A failed "Run now" returns a server error and records nothing.** The nested failure marks the whole transaction for rollback, including the failure record. | Reproduced | Generate the record in its own transaction and save the run result in another | S |
| 0.3 | **Simultaneous changes to one account can lose a balance update.** Balances are read, changed and written with no lock or version. | Code review | Add `@Version` to `Account` and retry on conflict, or lock account rows in a fixed order | M |
| 0.4 | **Filtering invoices by "Overdue" misses overdue invoices.** The status is worked out in a read-only transaction and never saved. | Reproduced: the filter returned 0, and the "Sent" filter returned the overdue invoice | Derive overdue from the due date and outstanding amount in queries, and stop storing it as a status | S |
| 0.5 | **An account's currency can be changed after it has transactions**, which mislabels its history. | Code review | Reject the change once entries other than the opening balance exist | S |

After fixing 0.1, check existing databases for duplicates: look for several successful rows in `recurring_rule_runs` for one rule in a short period. Reverse duplicate transactions through the application so that balances are corrected too.

### Security

| # | Problem | Evidence | Fix | Size |
| --- | --- | --- | --- | :-: |
| 0.6 | **An admin can become an owner and demote the existing owner.** Role changes only require admin rights. Admins can also invite someone as an owner. | Reproduced (role changes); code review (invitations) | Allow only owners to grant or remove the owner role, and always keep at least one owner | S |
| 0.7 | **Anyone signed in who has an invitation link can accept it.** If the token has no email claim, the API trusts the email in the request, and the invitation preview reveals which email to send. The Auth0 Action in `PERMISSIONS.md` does not add an email claim. | Reproduced: an unrelated user joined as admin | Require a verified email claim from the token, remove the request fallback, add the claim to the Auth0 Action, and expire invitations | M |
| 0.8 | **Uploaded files can run scripts on the app's domain.** Any file type is accepted and served publicly with the type the uploader claimed. Auth0 tokens are kept in local storage, where such a script could read them. | Reproduced: an HTML file was served as `text/html` without signing in | Allow only supported image types, checked by content. Serve files through an authenticated endpoint with a restrictive content security policy. | M |
| 0.9 | **Receipt links are public, never expire and are publicly cacheable.** | Code review | Replace them with authenticated downloads or short-lived signed links, and migrate stored `attachment_url` values | M |
| 0.10 | **Development settings are the defaults.** Security logging is at `DEBUG`, a real Auth0 tenant is the fallback, and `/api/debug/token` is always available. | Code review | Move these to a `dev` profile and make the app refuse to start when required settings are missing | S |
| 0.11 | **Invitation emails insert the workspace name into HTML unescaped**, and database error messages are returned to clients. | Code review | Escape template values and return generic messages for constraint errors | S |

### Build and deployment

| # | Problem | Evidence | Fix | Size |
| --- | --- | --- | --- | :-: |
| 0.12 | **`npm run build` fails.** The initial bundle is 1.91 MB against a 1.45 MB limit, and one component's styles are 20 bytes over theirs. | Reproduced on a clean install | Lazy-load routes with `loadComponent` and trim the recurring page styles. Do not raise the limits. | M |
| 0.13 | **The app will not start with `JPA_DDL_AUTO=validate`**, the setting `INSTALL.md` recommends for production. The database uses `char(3)` for currency and the code expects `varchar(3)`. | Reproduced | Add a migration that aligns the columns, fix any further mismatch it reveals, then make `validate` the default instead of `update` | S |
| 0.14 | **Docker Compose is incomplete.** It does not pass the `OPENAI_*` settings and has no volume for uploads. The image also lacks a tool to convert HEIC photos. | Code review | Pass the settings, add a volume, and install or replace the converter | S |
| 0.15 | **Receipt photos over 1 MB are likely to be rejected**, because Spring's default upload limit was never changed. | Code review | Set an explicit limit, and show it in the interface | S |
| 0.16 | **Allowed web origins are fixed to localhost**, so a frontend on another domain cannot call the API. | Code review | Read allowed origins from configuration | S |

## Phase 1: Build a safety net

Today there are three small backend test classes and one frontend test file, and no CI. The backend context test passes even though H2 rejects most of the table definitions, so it would not notice a broken schema.

1. **Test against real PostgreSQL (M).** Replace H2 with Testcontainers and run the Flyway migrations with `ddl-auto=validate`.
2. **Cover the rules that protect money and access (L).** Start with the ledger, recurring runs, invoice payments, role checks and isolation between workspaces. Every workspace endpoint needs a test proving that a member of another workspace is refused.
3. **Add CI with GitHub Actions (S).** On each pull request, run backend tests, frontend tests and the production build. Make them required for merging.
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
| **Split the largest pages** into a store, smaller components and separate template files. Follow `TransactionListStore` and `ReportsPageStore`. | `recurring-rules-page` has 1,390 lines, `dashboard` 956 and `workspace-page` 826 | L |
| **Use `OnPush` change detection** in every component. | None use it today, and the signal-based code suits it | M |
| **Generate API types from OpenAPI.** | Handwritten models can drift from the backend | S |
| **Attach the workspace header in an interceptor.** | Every service call currently adds it by hand | S |
| **Move Auth0 settings into environment configuration.** | The development tenant is compiled into the app | S |
| **Replace the automatic page translator** with translation keys everywhere. | It rewrites text across the whole page, so it can also translate names that users typed | M |
| **Remove the role demo pages** and their API endpoints. | They are examples, not product features | S |

### Decide on one permission model

Auth0 roles and workspace roles both exist, but business endpoints only use workspace roles. **Recommendation:** keep Auth0 for identity only and make workspace roles the single source of truth. A person can then be an owner in one workspace and a viewer in another. Update `PERMISSIONS.md` to match.

## Phase 3: Add features

Features are ordered by value against effort, favouring work the codebase already half supports.

| # | Feature | Size | Depends on |
| --- | --- | :-: | --- |
| 3.1 | Invoice screens | M | 0.4, Phase 1 |
| 3.2 | Member management and audit log | M | 0.6, 0.7 |
| 3.3 | Notifications and budget alerts | M | Outbox |
| 3.4 | Transaction import from CSV | M | Idempotency keys |
| 3.5 | Customers, invoice PDFs and email | L | 3.1, outbox, file storage |
| 3.6 | Multi-currency reporting | L | `Money` type, SQL reports |
| 3.7 | Bank connections | L | 3.4, 3.6 |

### 3.1 Invoice screens

The API is complete, but users cannot reach it.

- **Build:** an invoice list with filters, a detail page, a create and edit form, and payment recording. Let a scanned invoice become an invoice, since extraction already suggests one.
- **Design point:** recording a payment does not change any account balance today. Let the user pick the receiving account, then create the income transaction and the payment together.
- **Done when:** a user can create an invoice, record part payments until it is paid, and see matching account balances and reports.

### 3.2 Member management and audit log

- **Build:** remove a member, leave a workspace, transfer ownership, and an append-only history of who changed what and when.
- **Design point:** write each audit entry in the same transaction as the change it describes.
- **Done when:** removed members lose access on their next request, and admins can see every financial and membership change.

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
| Which permission model? | Workspace roles only, with Auth0 for identity | Phase 2 |
| Where will the app be hosted? | Any container host with managed PostgreSQL and S3-compatible storage | File storage work |
| Which countries will invoices support? | Start with one | 3.5 |
| Is bank connection worth its cost? | Decide after seeing how much CSV import is used | 3.7 |

## Known gaps in other documents

- `ARCHITECTURE.md` and `backend/README.md` leave out the `invoices` module.
- `INSTALL.md` tells readers to run `cd pilot-bill`, but the folder is `billpilot`. Its production steps also depend on fixes 0.12, 0.13, 0.14 and 0.16.
- `PERMISSIONS.md` lists Auth0 permissions that no business endpoint checks.
