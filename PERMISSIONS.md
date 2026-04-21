# BillPilot Auth0 Roles and Permissions

BillPilot uses Auth0 for identity management and Spring Security for API authorization.

## Auth0 API

Create one Auth0 API for the backend.

- Name: `BillPilot API`
- Identifier: `https://billpilot-api`
- Signing Algorithm: `RS256`

Enable these API settings:

- RBAC: enabled
- Add Permissions in the Access Token: enabled

The API identifier must match:

- Frontend: `frontend/src/app/auth/auth0.config.ts` -> `audience`
- Backend: `AUTH0_AUDIENCE`

## Roles

Create these Auth0 roles exactly as written:

- `Owner`
- `Admin`
- `Member`
- `Viewer`

Role hierarchy:

```text
Owner > Admin > Member > Viewer
```

## Permissions

Create these permissions on the Auth0 API.

All permissions:

```text
read:dashboard
read:profile
update:profile
change:password
read:users
invite:users
update:users
delete:users
read:accounts
create:accounts
update:accounts
delete:accounts
read:transactions
create:transactions
update:transactions
delete:transactions
read:invoices
create:invoices
update:invoices
delete:invoices
read:reports
manage:workspace
manage:billing
```

### Account

- `read:accounts`
- `create:accounts`
- `update:accounts`
- `delete:accounts`

### Dashboard

- `read:dashboard`

### Invoices

- `read:invoices`
- `create:invoices`
- `update:invoices`
- `delete:invoices`

### Profile

- `read:profile`
- `update:profile`
- `change:password`

### Reports

- `read:reports`

### Transactions

- `read:transactions`
- `create:transactions`
- `update:transactions`
- `delete:transactions`

### Users

- `read:users`
- `invite:users`
- `update:users`
- `delete:users`

### Workspace and Billing

- `manage:workspace`
- `manage:billing`

## Role Permission Mapping

### Viewer

Use for read-only users.

- `read:dashboard`
- `read:profile`
- `read:accounts`
- `read:transactions`
- `read:invoices`
- `read:reports`

### Member

Use for normal application users.

- All `Viewer` permissions
- `update:profile`
- `change:password`
- `create:accounts`
- `update:accounts`
- `create:transactions`
- `update:transactions`
- `create:invoices`
- `update:invoices`

### Admin

Use for workspace administrators.

- All `Member` permissions
- `read:users`
- `invite:users`
- `update:users`
- `delete:users`
- `delete:accounts`
- `delete:transactions`
- `delete:invoices`
- `manage:workspace`

### Owner

Use for the account/workspace owner.

- All `Admin` permissions
- `manage:billing`

## Auth0 Action for Roles Claim

Auth0 does not include roles in tokens by default. Add this Action to the Login flow:

```js
exports.onExecutePostLogin = async (event, api) => {
  const namespace = 'https://billpilot.com';
  const roles = event.authorization?.roles || [];

  api.idToken.setCustomClaim(`${namespace}/roles`, roles);
  api.accessToken.setCustomClaim(`${namespace}/roles`, roles);
};
```

Do not call `api.access.deny(...)` in this Action unless you intentionally want Auth0 to block login.

## Application URLs

For local development, add the frontend URL to the Auth0 Single Page Application settings.

Allowed Callback URLs:

```text
http://localhost:4200, http://127.0.0.1:4201, http://127.0.0.1:4202
```

Allowed Logout URLs:

```text
http://localhost:4200, http://127.0.0.1:4201, http://127.0.0.1:4202
```

Allowed Web Origins:

```text
http://localhost:4200, http://127.0.0.1:4201, http://127.0.0.1:4202
```

## Backend Enforcement

Current backend endpoints enforce roles with Spring Security:

- `/api/protected`: any authenticated user
- `/api/profile`: any authenticated user
- `/api/viewer`: `Owner`, `Admin`, `Member`, or `Viewer`
- `/api/member`: `Owner`, `Admin`, or `Member`
- `/api/admin`: `Owner` or `Admin`
- `/api/owner`: `Owner`

The backend maps Auth0 role claims from:

```text
https://billpilot.com/roles
```

to Spring Security authorities:

```text
ROLE_OWNER
ROLE_ADMIN
ROLE_MEMBER
ROLE_VIEWER
```

Auth0 API permissions are emitted in the `permissions` access-token claim when "Add Permissions in the Access Token" is enabled.

## User Assignment

After creating roles and permissions:

1. Go to Auth0 -> User Management -> Users.
2. Open the user.
3. Open the Roles tab.
4. Assign one of `Owner`, `Admin`, `Member`, or `Viewer`.
5. Log out and log in again so Auth0 issues fresh tokens.
