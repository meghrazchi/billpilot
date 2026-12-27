-- A payment can create the transaction that books it on an account. Such a transaction
-- belongs to the payment and disappears together with it.
alter table invoice_payments add column owns_transaction boolean not null default false;
create index idx_invoice_payments_transaction on invoice_payments (transaction_id) where transaction_id is not null;

-- The client sends the same id when it repeats a request, so a retry cannot record it twice.
alter table invoices add column request_id uuid;
create unique index idx_invoices_request on invoices (workspace_id, request_id) where request_id is not null;
alter table invoice_payments add column request_id uuid;
create unique index idx_invoice_payments_request on invoice_payments (invoice_id, request_id) where request_id is not null;
