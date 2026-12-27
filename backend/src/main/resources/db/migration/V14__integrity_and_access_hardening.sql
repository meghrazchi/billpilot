-- Currency columns: char(3) does not match the varchar(3) the application maps,
-- so the schema could never pass validation.
alter table accounts alter column currency type varchar(3);
alter table transactions alter column currency type varchar(3);
alter table invoices alter column currency type varchar(3);

-- Optimistic versions stop a stale write from overwriting a newer balance.
alter table accounts add column version bigint not null default 0;
alter table invoices add column version bigint not null default 0;

-- A rule may succeed only once per scheduled date. Runs recorded before this migration
-- keep a null date, so historical duplicates do not block the index.
alter table recurring_rule_runs add column scheduled_for date;
create unique index idx_recurring_rule_runs_once_per_date
    on recurring_rule_runs (recurring_rule_id, scheduled_for)
    where status = 'SUCCESS';

-- Failed rules wait before the scheduler tries them again.
alter table recurring_rules add column next_attempt_at timestamptz;

-- Overdue is derived from the due date and is no longer stored.
update invoices
set status = case when paid_amount > 0 then 'PARTIALLY_PAID'::invoice_status else 'SENT'::invoice_status end
where status = 'OVERDUE';
alter table invoices add constraint chk_invoices_overdue_is_derived check (status <> 'OVERDUE');

-- Invitations expire. Pending ones get a full week from the upgrade.
alter table workspace_invitations add column expires_at timestamptz;
update workspace_invitations set expires_at = now() + interval '7 days';
alter table workspace_invitations alter column expires_at set not null;

-- Replace public attachment links with authenticated ones, then remove the public tokens.
update transactions t
set attachment_url = '/api/attachments/' || a.id || '/content'
from attachments a
where t.attachment_url = '/api/public/attachments/' || a.access_token || '/content';

update transactions t
set prior_attachment_urls = (
    select jsonb_agg(coalesce(to_jsonb('/api/attachments/' || a.id || '/content'), item.value) order by item.position)
    from jsonb_array_elements(t.prior_attachment_urls) with ordinality as item(value, position)
    left join attachments a
        on item.value #>> '{}' = '/api/public/attachments/' || a.access_token || '/content'
)
where jsonb_array_length(t.prior_attachment_urls) > 0;

drop index idx_attachments_access_token;
alter table attachments drop column access_token;
