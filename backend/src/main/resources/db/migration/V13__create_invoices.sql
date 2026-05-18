do $$
begin
  if not exists (select 1 from pg_type where typname = 'invoice_status') then
    create type invoice_status as enum ('DRAFT', 'SENT', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED');
  end if;

  if not exists (select 1 from pg_type where typname = 'invoice_source') then
    create type invoice_source as enum ('MANUAL', 'RECURRING_RULE');
  end if;
end $$;

create table if not exists invoices (
  id uuid primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  recurring_rule_id uuid references recurring_rules(id) on delete set null,
  customer_name varchar(200) not null,
  description varchar(500),
  notes text,
  total_amount numeric(19, 2) not null,
  paid_amount numeric(19, 2) not null default 0,
  currency char(3) not null,
  issue_date date not null,
  due_date date not null,
  settled_at date,
  status invoice_status not null,
  source invoice_source not null default 'MANUAL',
  reminder_count integer not null default 0,
  last_reminder_at timestamptz,
  created_by varchar(255) not null,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create index if not exists idx_invoices_workspace_due on invoices(workspace_id, due_date);
create index if not exists idx_invoices_workspace_status on invoices(workspace_id, status);
create index if not exists idx_invoices_workspace_currency on invoices(workspace_id, currency);
create index if not exists idx_invoices_workspace_created_by on invoices(workspace_id, created_by);

create table if not exists invoice_payments (
  id uuid primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  invoice_id uuid not null references invoices(id) on delete cascade,
  amount numeric(19, 2) not null,
  paid_at date not null,
  reference varchar(255),
  transaction_id uuid references transactions(id) on delete set null,
  recorded_by varchar(255) not null,
  created_at timestamptz not null
);

create index if not exists idx_invoice_payments_invoice on invoice_payments(invoice_id, paid_at desc);
create index if not exists idx_invoice_payments_workspace_created on invoice_payments(workspace_id, created_at desc);

create table if not exists invoice_reminders (
  id uuid primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  invoice_id uuid not null references invoices(id) on delete cascade,
  channel varchar(32) not null,
  recipient varchar(255),
  message text,
  sent_by varchar(255) not null,
  sent_at timestamptz not null
);

create index if not exists idx_invoice_reminders_invoice on invoice_reminders(invoice_id, sent_at desc);
