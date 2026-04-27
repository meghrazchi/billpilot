create table if not exists receipt_extractions
(
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces (id) on delete cascade,
    attachment_id uuid not null references attachments (id) on delete cascade,
    status varchar(24) not null,
    model varchar(120),
    result_json text,
    warnings_json text,
    confidence_json text,
    created_by varchar(255) not null,
    created_at timestamptz not null default now(),
    confirmed_by varchar(255),
    confirmed_at timestamptz
);

create index if not exists idx_receipt_extractions_workspace_created_at
    on receipt_extractions (workspace_id, created_at desc);

create index if not exists idx_receipt_extractions_workspace_attachment
    on receipt_extractions (workspace_id, attachment_id);

