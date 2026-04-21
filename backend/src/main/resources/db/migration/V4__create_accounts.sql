do $$
begin
  if not exists (select 1 from pg_type where typname = 'account_type') then
    create type account_type as enum ('BANK_ACCOUNT', 'CASH_WALLET', 'CREDIT_CARD', 'SAVINGS_ACCOUNT');
  end if;

  if not exists (select 1 from pg_type where typname = 'account_entry_type') then
    create type account_entry_type as enum ('OPENING_BALANCE', 'TRANSFER_DEBIT', 'TRANSFER_CREDIT', 'ADJUSTMENT');
  end if;
end $$;

create table accounts (
  id uuid primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name varchar(160) not null,
  type account_type not null,
  currency char(3) not null,
  opening_balance numeric(19, 2) not null,
  current_balance numeric(19, 2) not null,
  credit_limit numeric(19, 2),
  is_archived boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create index idx_accounts_workspace on accounts(workspace_id);
create index idx_accounts_workspace_archived on accounts(workspace_id, is_archived);

create table account_entries (
  id uuid primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  type account_entry_type not null,
  amount numeric(19, 2) not null,
  balance_after numeric(19, 2) not null,
  description varchar(500),
  transfer_group_id uuid,
  created_at timestamptz not null
);

create index idx_account_entries_account_created on account_entries(account_id, created_at);
create index idx_account_entries_transfer_group on account_entries(transfer_group_id);
