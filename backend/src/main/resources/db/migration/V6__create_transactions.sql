do $$
begin
  if not exists (select 1 from pg_type where typname = 'transaction_type') then
    create type transaction_type as enum ('INCOME', 'EXPENSE', 'TRANSFER');
  end if;
end $$;

create table transactions (
  id uuid primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  account_id uuid not null references accounts(id),
  destination_account_id uuid references accounts(id),
  type transaction_type not null,
  category_id uuid references categories(id),
  amount numeric(19, 2) not null,
  currency char(3) not null,
  transaction_date date not null,
  description varchar(500),
  notes text,
  attachment_url varchar(1000),
  created_by varchar(255) not null,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create index idx_transactions_workspace_date on transactions(workspace_id, transaction_date desc);
create index idx_transactions_workspace_account on transactions(workspace_id, account_id);
create index idx_transactions_workspace_category on transactions(workspace_id, category_id);
create index idx_transactions_workspace_type on transactions(workspace_id, type);

create table transaction_tags (
  transaction_id uuid not null references transactions(id) on delete cascade,
  tag varchar(64) not null,
  primary key (transaction_id, tag)
);

create index idx_transaction_tags_tag on transaction_tags(tag);

alter table account_entries
  add column transaction_id uuid references transactions(id) on delete set null;

create index idx_account_entries_transaction on account_entries(transaction_id);
