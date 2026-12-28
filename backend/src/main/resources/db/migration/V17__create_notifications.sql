-- One row per event, however many people hear about it. It stays, so the event is never announced again.
create table alerts (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces (id) on delete cascade,
    kind varchar(32) not null check (kind in ('BUDGET', 'INVOICE_OVERDUE', 'BILL_DUE', 'RULE_FAILED')),
    event_key varchar(200) not null,
    subject_id uuid not null,
    label varchar(500) not null,
    data jsonb not null,
    -- Cleared when a budget is changed and is no longer reached, so that it can warn again.
    active boolean not null default true,
    created_at timestamptz not null default now()
);
create unique index idx_alerts_once_per_event on alerts (workspace_id, event_key) where active;

-- One row per person who chose to hear about the event when it happened.
create table notifications (
    id uuid primary key default gen_random_uuid(),
    alert_id uuid not null references alerts (id) on delete cascade,
    workspace_id uuid not null references workspaces (id) on delete cascade,
    user_subject varchar(255) not null,
    in_app boolean not null,
    read_at timestamptz,
    -- Empty when the person did not ask for an email.
    email_address varchar(255),
    -- Notifications with the same batch go into one email.
    email_batch uuid,
    email_attempts integer not null default 0,
    email_next_attempt_at timestamptz,
    email_sent_at timestamptz,
    created_at timestamptz not null default now(),
    unique (alert_id, user_subject)
);
create index idx_notifications_person on notifications (workspace_id, user_subject, created_at desc) where in_app;
create index idx_notifications_unsent on notifications (email_batch) where email_address is not null and email_sent_at is null;

-- Personal, and the same in every workspace. Without a row: shown in the app, no email.
create table notification_preferences (
    user_subject varchar(255) not null,
    kind varchar(32) not null check (kind in ('BUDGET', 'INVOICE_OVERDUE', 'BILL_DUE', 'RULE_FAILED')),
    in_app boolean not null,
    -- The verified address the person had when switching email on. Empty means no email.
    email_address varchar(255),
    primary key (user_subject, kind)
);
