create table if not exists workspaces (
    id uuid primary key,
    name varchar(255) not null,
    created_by_subject varchar(255) not null,
    created_at timestamp with time zone not null
);

create table if not exists workspace_memberships (
    id uuid primary key,
    workspace_id uuid not null references workspaces(id),
    user_subject varchar(255) not null,
    email varchar(255) not null,
    role varchar(32) not null,
    created_at timestamp with time zone not null
);

create unique index if not exists idx_workspace_membership_workspace_subject
    on workspace_memberships(workspace_id, user_subject);

create index if not exists idx_workspace_membership_subject
    on workspace_memberships(user_subject);

create table if not exists workspace_invitations (
    id uuid primary key,
    workspace_id uuid not null references workspaces(id),
    email varchar(255) not null,
    role varchar(32) not null,
    status varchar(32) not null,
    invited_by_subject varchar(255) not null,
    created_at timestamp with time zone not null
);

create index if not exists idx_workspace_invitation_workspace_email
    on workspace_invitations(workspace_id, email);
