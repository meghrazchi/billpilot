create table budgets (
  id uuid primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  category_id uuid not null references categories(id),
  month integer not null check (month between 1 and 12),
  year integer not null check (year between 2000 and 2100),
  planned_amount numeric(19, 2) not null,
  alert_threshold_percent integer not null check (alert_threshold_percent between 1 and 100),
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create index idx_budgets_workspace_month on budgets(workspace_id, year, month);
create unique index idx_budgets_workspace_category_month on budgets(workspace_id, category_id, year, month);
