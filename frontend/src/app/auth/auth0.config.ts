export const auth0Config = {
  domain: 'dev-hcgxnme5a03xyhjw.eu.auth0.com',
  clientId: 'hEiNMcP8w4JXWgPnhyMD0uTya9FkfDXT',
  audience: 'https://billpilot-api',
  rolesClaim: 'https://billpilot.com/roles',
  databaseConnection: 'Username-Password-Authentication'
} as const;

export type BillPilotRole = 'Owner' | 'Admin' | 'Member' | 'Viewer';

export const roleRank: Record<BillPilotRole, number> = {
  Owner: 4,
  Admin: 3,
  Member: 2,
  Viewer: 1
};
