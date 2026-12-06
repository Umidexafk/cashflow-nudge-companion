alter table public.invoices
  add column if not exists paid_by uuid,
  add column if not exists paid_by_label text,
  add column if not exists status_before_paid text,
  add column if not exists original_amount numeric,
  add column if not exists amount_received numeric not null default 0;