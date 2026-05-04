# BillPilot Auth0 Roles and Permissions

BillPilot uses Auth0 for authentication and token issuance, and Spring Security for API authentication.

## 1) Auth0 API configuration

Create one Auth0 API:

- Name: `BillPilot API`
- Identifier: `https://billpilot-api`
- Signing Algorithm: `RS256`

Enable:
- RBAC
- Add Permissions in the Access Token

Audience must match in both places:
- Frontend: `frontend/src/app/auth/auth0.config.ts` (`audience`)
- Backend: `AUTH0_AUDIENCE`

## 2) Roles

Use these exact role names:

- `Owner`
- `Admin`
- `Member`
- `Viewer`

Hierarchy:

```text
Owner > Admin > Member > Viewer
```

## 3) Permissions

Recommended Auth0 permission set:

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

## 4) Suggested role mapping

### Viewer
- `read:dashboard`
- `read:profile`
- `read:accounts`
- `read:transactions`
- `read:invoices`
- `read:reports`

### Member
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
- All `Admin` permissions
- `manage:billing`

## 5) Roles claim action (required)

BillPilot expects roles in a custom claim (`https://billpilot.com/roles`). Add this post-login Action:

```js
exports.onExecutePostLogin = async (event, api) => {
  const namespace = 'https://billpilot.com';
  const roles = event.authorization?.roles || [];

  api.idToken.setCustomClaim(`${namespace}/roles`, roles);
  api.accessToken.setCustomClaim(`${namespace}/roles`, roles);
};
```

## 6) Local Auth0 app URLs

Set these in the Auth0 SPA application:

- Allowed Callback URLs:
  `http://localhost:4200, http://127.0.0.1:4201, http://127.0.0.1:4202`
- Allowed Logout URLs:
  `http://localhost:4200, http://127.0.0.1:4201, http://127.0.0.1:4202`
- Allowed Web Origins:
  `http://localhost:4200, http://127.0.0.1:4201, http://127.0.0.1:4202`

## 7) Backend enforcement model

Current behavior:

1. Route-level authentication:
   - `/health` and `/api/public/**` are public
   - `/api/**` requires valid JWT
2. Role-specific sample endpoints:
   - `/api/viewer`, `/api/member`, `/api/admin`, `/api/owner` use `@PreAuthorize`
3. Business endpoints:
   - authorization is mostly enforced in service layer through workspace membership and minimum workspace role checks
   - workspace-scoped endpoints require `X-Workspace-Id`

Role claim mapping:

```text
https://billpilot.com/roles
```

maps to authorities:

```text
ROLE_OWNER
ROLE_ADMIN
ROLE_MEMBER
ROLE_VIEWER
```

Auth0 permission claims are available in `permissions` claim and exposed on profile/debug endpoints.

## 8) User assignment

1. Auth0 -> User Management -> Users
2. Open user
3. Roles tab
4. Assign one or more of `Owner`, `Admin`, `Member`, `Viewer`
5. Re-login to refresh tokens
