do $$
begin
  if not exists (select 1 from pg_type where typname = 'recurring_target_type') then
    create type recurring_target_type as enum ('TRANSACTION', 'INVOICE');
  end if;

  if not exists (select 1 from pg_type where typname = 'recurring_frequency') then
    create type recurring_frequency as enum ('WEEKLY', 'MONTHLY', 'YEARLY');
  end if;

  if not exists (select 1 from pg_type where typname = 'recurring_run_status') then
    create type recurring_run_status as enum ('SUCCESS', 'SKIPPED', 'FAILED');
  end if;
end $$;

create table recurring_rules (
  id uuid primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name varchar(160) not null,
  target_type recurring_target_type not null,
  frequency recurring_frequency not null,
  start_date date not null,
  end_date date,
  next_run_at date not null,
  is_paused boolean not null default false,
  template_data text not null,
  last_error text,
  created_by varchar(255) not null,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create index idx_recurring_rules_workspace on recurring_rules(workspace_id);
create index idx_recurring_rules_due on recurring_rules(is_paused, next_run_at);

create table recurring_rule_runs (
  id uuid primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  recurring_rule_id uuid not null references recurring_rules(id) on delete cascade,
  status recurring_run_status not null,
  target_id uuid,
  message text,
  run_at timestamptz not null
);

create index idx_recurring_rule_runs_rule on recurring_rule_runs(recurring_rule_id, run_at desc);
