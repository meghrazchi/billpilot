do $$
begin
    if not exists (select 1 from pg_type where typname = 'workspace_role') then
        create type workspace_role as enum ('OWNER', 'ADMIN', 'MEMBER', 'VIEWER');
    end if;

    if not exists (select 1 from pg_type where typname = 'invitation_status') then
        create type invitation_status as enum ('PENDING', 'ACCEPTED', 'REVOKED');
    end if;
end $$;

alter table workspace_memberships
    alter column role type workspace_role
    using role::workspace_role;

alter table workspace_invitations
    alter column role type workspace_role
    using role::workspace_role;

alter table workspace_invitations
    alter column status type invitation_status
    using status::invitation_status;
