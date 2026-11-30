-- 'manual': an instruction a person must carry out (e.g. refund by bank transfer),
-- shown in the admin panel and never retried automatically.
alter table public.payment_ops drop constraint payment_ops_status_check;
alter table public.payment_ops add constraint payment_ops_status_check check (status in ('pending', 'manual', 'succeeded', 'failed'));
