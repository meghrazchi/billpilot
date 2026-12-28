# Sign-in and permissions

Auth0 proves who a person is. BillPilot decides what they may do, using the role they hold in each workspace. The same person can own one workspace and only view another.

## Workspace roles

| Action | Viewer | Member | Admin | Owner |
| --- | :-: | :-: | :-: | :-: |
| View accounts, transactions, budgets, receipts and reports | ✅ | ✅ | ✅ | ✅ |
| Add, edit and delete financial records | | ✅ | ✅ | ✅ |
| Invite and remove people, withdraw invitations, change roles | | | ✅ | ✅ |
| See the history of changes | | | ✅ | ✅ |
| Grant or remove the owner role, remove an owner, hand over ownership | | | | ✅ |
| Read their own notifications and choose what to hear about | ✅ | ✅ | ✅ | ✅ |
| Leave the workspace | ✅ | ✅ | ✅ | ✅ |

- Whoever creates a workspace becomes its owner.
- A workspace always keeps at least one owner.
- The last owner cannot leave or be removed. They first hand over ownership and become an administrator.
- A removed member loses access with their next request, and open invitations to their address are withdrawn. What they entered stays.
- Invitations expire after seven days. Only the invited person can accept one, using a verified email address.

Roles are managed on the **Workspace** page and stored in the database. The API checks them on every request. The interface hides actions a person cannot use, but that is a convenience, not the protection.

## Auth0 setup

### 1. Create the API

- **Name:** `BillPilot API`
- **Identifier:** `https://billpilot-api`
- **Signing algorithm:** `RS256`

The identifier is the audience. It must match `AUTH0_AUDIENCE` in the backend and `audience` in `frontend/src/app/auth/auth0.config.ts`.

### 2. Create the application

Create a **Single Page Application** and set all three of these to `http://localhost:4200`, plus your production address:

- Allowed Callback URLs
- Allowed Logout URLs
- Allowed Web Origins

### 3. Add the email to the access token (required)

Create an Action, deploy it, and add it to the **post-login** trigger:

```js
exports.onExecutePostLogin = async (event, api) => {
  const namespace = 'https://billpilot.com';

  api.accessToken.setCustomClaim(`${namespace}/email`, event.user.email);
  api.accessToken.setCustomClaim(`${namespace}/email_verified`, event.user.email_verified === true);
};
```

**Without this Action nobody can accept an invitation.** People who are already signed in must sign in again to get the new claims.

To check it, start the backend with `./gradlew bootRun` and call `GET /api/debug/token` with an access token. `verifiedEmail` should contain the address. This endpoint exists only in the `dev` profile.

### Auth0 roles are not used for access

You do not need to create roles or permissions in Auth0. If your Action already adds a `https://billpilot.com/roles` claim, you can leave it: the profile endpoint returns those roles, but they do not grant access to workspace data.

## How the API protects data

- Only `/health` is public. Everything under `/api/` needs a valid token.
- Requests for workspace data carry an `X-Workspace-Id` header. The API confirms that the caller belongs to that workspace and holds the role the action needs.
- Receipt images are served only to members of the workspace they belong to.
