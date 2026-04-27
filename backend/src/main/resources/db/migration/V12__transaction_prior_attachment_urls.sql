alter table transactions
    add column if not exists prior_attachment_urls jsonb not null default '[]'::jsonb;
