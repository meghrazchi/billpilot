-- Who changed what and when. Written in the same transaction as the change it describes.
create table audit_entries (
    id bigint generated always as identity primary key,
    workspace_id uuid not null references workspaces (id) on delete cascade,
    occurred_at timestamptz not null default now(),
    -- Both are empty for changes made by the scheduler. The address is kept, because the member may leave.
    actor_subject varchar(255),
    actor_email varchar(255),
    action varchar(16) not null check (action in ('CREATED', 'UPDATED', 'DELETED')),
    entity_type varchar(32) not null,
    entity_id uuid not null,
    label varchar(500) not null,
    changes jsonb not null
);
create index idx_audit_entries_workspace on audit_entries (workspace_id, id desc);

-- Entries only disappear together with their whole workspace. That delete arrives through the
-- foreign key, which runs one trigger level deeper than a direct statement.
create function reject_audit_change() returns trigger language plpgsql as $$
begin
    if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
        return old;
    end if;
    raise exception 'audit_entries is append-only';
end;
$$;
create trigger audit_entries_append_only before update or delete on audit_entries
    for each row execute function reject_audit_change();
