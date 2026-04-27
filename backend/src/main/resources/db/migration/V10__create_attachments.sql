create table if not exists attachments
(
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces (id) on delete cascade,
    original_filename varchar(255) not null,
    content_type varchar(120) not null,
    size_bytes bigint not null,
    sha256 varchar(64) not null,
    access_token varchar(64) not null,
    storage_path varchar(500) not null,
    created_by varchar(255) not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_attachments_workspace_created_at
    on attachments (workspace_id, created_at desc);

create index if not exists idx_attachments_workspace_sha256
    on attachments (workspace_id, sha256);

create unique index if not exists idx_attachments_access_token
    on attachments (access_token);
