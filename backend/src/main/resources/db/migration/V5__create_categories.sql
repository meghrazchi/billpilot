do $$
begin
  if not exists (select 1 from pg_type where typname = 'category_type') then
    create type category_type as enum ('INCOME', 'EXPENSE');
  end if;
end $$;

create table categories (
  id uuid primary key,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name varchar(120) not null,
  type category_type not null,
  icon varchar(64) not null,
  color varchar(16) not null,
  is_default boolean not null default false,
  is_archived boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create index idx_categories_workspace on categories(workspace_id);
create index idx_categories_workspace_type_archived on categories(workspace_id, type, is_archived);
create unique index idx_categories_workspace_type_name on categories(workspace_id, type, lower(name));
