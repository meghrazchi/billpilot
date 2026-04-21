do $$
begin
    if exists (
        select 1
        from information_schema.columns
        where table_name = 'workspace_memberships'
            and column_name = 'role'
            and udt_name <> 'workspace_role'
    ) then
        raise exception 'workspace_memberships.role must use workspace_role enum';
    end if;

    if exists (
        select 1
        from information_schema.columns
        where table_name = 'workspace_invitations'
            and column_name = 'role'
            and udt_name <> 'workspace_role'
    ) then
        raise exception 'workspace_invitations.role must use workspace_role enum';
    end if;

    if exists (
        select 1
        from information_schema.columns
        where table_name = 'workspace_invitations'
            and column_name = 'status'
            and udt_name <> 'invitation_status'
    ) then
        raise exception 'workspace_invitations.status must use invitation_status enum';
    end if;
end $$;
