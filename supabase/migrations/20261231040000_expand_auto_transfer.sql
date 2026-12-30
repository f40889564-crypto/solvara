alter table public.payment_requests
  add column if not exists external_reference text,
  add column if not exists suspicious boolean not null default false,
  add column if not exists suspicious_reason text,
  add column if not exists disputed_at timestamptz,
  add column if not exists dispute_reason text,
  add column if not exists reuploaded_at timestamptz;

alter table public.payment_receipts
  add column if not exists receipt_version integer not null default 1,
  add column if not exists is_active boolean not null default true,
  add column if not exists replaced_at timestamptz,
  add column if not exists replaced_by uuid references auth.users(id);

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conrelid = 'public.payment_receipts'::regclass
      and contype = 'u'
      and conname = 'payment_receipts_payment_request_id_key'
  ) then
    alter table public.payment_receipts drop constraint payment_receipts_payment_request_id_key;
  end if;
end;
$$;

create unique index if not exists payment_receipts_active_request_uidx
on public.payment_receipts(payment_request_id)
where is_active;

create table if not exists public.payment_audit_logs (
  id uuid primary key default gen_random_uuid(),
  payment_request_id uuid not null references public.payment_requests(id) on delete cascade,
  actor_id uuid not null references auth.users(id),
  action text not null,
  old_status text,
  new_status text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.payment_disputes (
  id uuid primary key default gen_random_uuid(),
  payment_request_id uuid not null references public.payment_requests(id) on delete cascade,
  payer_id uuid not null references auth.users(id),
  reason text not null check (char_length(trim(reason)) between 10 and 1000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved')),
  admin_note text,
  resolved_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_receipt_duplicates (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.payment_receipts(id) on delete cascade,
  duplicate_of_receipt_id uuid not null references public.payment_receipts(id) on delete cascade,
  sha256 text not null,
  created_at timestamptz not null default now(),
  unique(receipt_id, duplicate_of_receipt_id)
);

create table if not exists public.payment_invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  buyer_id uuid not null references auth.users(id),
  amount numeric(12,2) not null check (amount > 0 and amount <= 100000000),
  currency text not null default 'UZS' check (currency = 'UZS'),
  status text not null default 'active' check (status in ('active', 'locked', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.payment_invoices enable row level security;

create policy "payment_invoices_participant_select"
on public.payment_invoices for select to authenticated
using (
  public.is_admin()
  or buyer_id = auth.uid()
  or exists (
    select 1
    from public.orders o
    where o.id = order_id
      and o.developer_id = auth.uid()
  )
);

create or replace function public.set_payment_invoice(p_order_id uuid, p_amount numeric)
returns public.payment_invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders%rowtype;
  invoice public.payment_invoices%rowtype;
begin
  select * into o
  from public.orders
  where id = p_order_id
  for update;

  if not found then raise exception 'order_not_found'; end if;
  if o.buyer_id <> auth.uid() then raise exception 'not_order_owner'; end if;

  insert into public.payment_invoices(order_id, buyer_id, amount)
  values (p_order_id, auth.uid(), p_amount)
  on conflict (order_id)
  do update set amount = excluded.amount,
                updated_at = now()
  where public.payment_invoices.status = 'active'
  returning * into invoice;

  if not found then
    raise exception 'invoice_locked';
  end if;
  return invoice;
end;
$$;

revoke all on function public.set_payment_invoice(uuid, numeric) from public;
grant execute on function public.set_payment_invoice(uuid, numeric) to authenticated;

alter table public.payment_audit_logs enable row level security;
alter table public.payment_disputes enable row level security;
alter table public.payment_receipt_duplicates enable row level security;

create policy "payment_audit_admin_select"
on public.payment_audit_logs for select to authenticated
using (public.is_admin());

create policy "payment_disputes_participant_select"
on public.payment_disputes for select to authenticated
using (
  public.is_admin()
  or payer_id = auth.uid()
  or exists (
    select 1
    from public.payment_requests r
    where r.id = payment_request_id
      and r.payee_id = auth.uid()
  )
);

create policy "payment_disputes_payer_insert"
on public.payment_disputes for insert to authenticated
with check (
  payer_id = auth.uid()
  and exists (
    select 1
    from public.payment_requests r
    where r.id = payment_request_id
      and r.payer_id = auth.uid()
  )
);

create policy "payment_duplicate_admin_select"
on public.payment_receipt_duplicates for select to authenticated
using (public.is_admin());

create index if not exists payment_requests_status_created_idx
on public.payment_requests(status, created_at desc);
create index if not exists payment_requests_suspicious_idx
on public.payment_requests(suspicious, created_at desc);
create index if not exists payment_receipts_sha256_idx
on public.payment_receipts(sha256);
create index if not exists payment_audit_request_idx
on public.payment_audit_logs(payment_request_id, created_at desc);
create index if not exists payment_disputes_request_idx
on public.payment_disputes(payment_request_id, created_at desc);

create or replace function public.submit_payment_dispute(p_request_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  request public.payment_requests%rowtype;
  dispute_id uuid;
begin
  select * into request
  from public.payment_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'payment_request_not_found';
  end if;
  if request.payer_id <> auth.uid() then
    raise exception 'not_payment_owner';
  end if;
  if request.status = 'pending' then
    raise exception 'payment_still_pending';
  end if;

  insert into public.payment_disputes(payment_request_id, payer_id, reason)
  values (p_request_id, auth.uid(), left(trim(p_reason), 1000))
  returning id into dispute_id;

  update public.payment_requests
  set disputed_at = now(),
      dispute_reason = left(trim(p_reason), 1000),
      updated_at = now()
  where id = p_request_id;

  insert into public.payment_audit_logs(
    payment_request_id,
    actor_id,
    action,
    old_status,
    new_status,
    metadata
  )
  values (
    p_request_id,
    auth.uid(),
    'dispute_submitted',
    request.status,
    request.status,
    jsonb_build_object('reason', left(trim(p_reason), 1000))
  );

  return dispute_id;
end;
$$;

revoke all on function public.submit_payment_dispute(uuid, text) from public;
grant execute on function public.submit_payment_dispute(uuid, text) to authenticated;

create or replace function public.resubmit_rejected_payment(
  p_request_id uuid,
  p_amount numeric,
  p_note text,
  p_external_reference text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  old_request public.payment_requests%rowtype;
  new_request_id uuid;
begin
  select * into old_request
  from public.payment_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'payment_request_not_found';
  end if;
  if old_request.payer_id <> auth.uid() then
    raise exception 'not_payment_owner';
  end if;
  if old_request.status <> 'rejected' then
    raise exception 'payment_not_rejected';
  end if;
  if p_amount <= 0 or p_amount > 100000000 then
    raise exception 'invalid_amount';
  end if;

  insert into public.payment_requests(
    order_id,
    payer_id,
    payee_id,
    payer_account_type,
    amount,
    note,
    external_reference,
    status
  )
  values (
    old_request.order_id,
    old_request.payer_id,
    old_request.payee_id,
    old_request.payer_account_type,
    p_amount,
    left(coalesce(p_note, ''), 500),
    nullif(trim(coalesce(p_external_reference, '')), ''),
    'pending'
  )
  returning id into new_request_id;

  insert into public.payment_audit_logs(
    payment_request_id,
    actor_id,
    action,
    old_status,
    new_status,
    metadata
  )
  values (
    new_request_id,
    auth.uid(),
    'payment_resubmitted',
    'rejected',
    'pending',
    jsonb_build_object('source_request_id', p_request_id)
  );

  return new_request_id;
end;
$$;

revoke all on function public.resubmit_rejected_payment(uuid, numeric, text, text) from public;
grant execute on function public.resubmit_rejected_payment(uuid, numeric, text, text) to authenticated;

create or replace function public.register_payment_receipt(
  p_request_id uuid,
  p_storage_path text,
  p_mime_type text,
  p_size_bytes integer,
  p_sha256 text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  request public.payment_requests%rowtype;
  receipt_id uuid;
  duplicate_receipt public.payment_receipts%rowtype;
  expected_prefix text;
  version_number integer;
begin
  select * into request
  from public.payment_requests
  where id = p_request_id
  for update;

  if not found then raise exception 'payment_request_not_found'; end if;
  if request.payer_id <> auth.uid() then raise exception 'not_payment_owner'; end if;
  if request.status <> 'pending' then raise exception 'payment_not_pending'; end if;

  expected_prefix := auth.uid()::text || '/' || p_request_id::text || '/';
  if p_storage_path is null or left(p_storage_path, char_length(expected_prefix)) <> expected_prefix then
    raise exception 'invalid_receipt_path';
  end if;
  if p_mime_type not in ('image/jpeg', 'image/png', 'image/webp') then
    raise exception 'invalid_receipt_type';
  end if;
  if p_size_bytes <= 0 or p_size_bytes > 5242880 then
    raise exception 'invalid_receipt_size';
  end if;
  if char_length(p_sha256) <> 64 then raise exception 'invalid_receipt_hash'; end if;

  select coalesce(max(receipt_version), 0) + 1
  into version_number
  from public.payment_receipts
  where payment_request_id = p_request_id;

  update public.payment_receipts
  set is_active = false,
      replaced_at = now()
  where payment_request_id = p_request_id
    and is_active;

  insert into public.payment_receipts(
    payment_request_id,
    storage_path,
    mime_type,
    size_bytes,
    sha256,
    uploaded_by,
    receipt_version,
    is_active
  )
  values (
    p_request_id,
    p_storage_path,
    p_mime_type,
    p_size_bytes,
    lower(p_sha256),
    auth.uid(),
    version_number,
    true
  )
  returning id into receipt_id;

  select * into duplicate_receipt
  from public.payment_receipts
  where sha256 = lower(p_sha256)
    and id <> receipt_id
  order by created_at
  limit 1;

  if found then
    insert into public.payment_receipt_duplicates(receipt_id, duplicate_of_receipt_id, sha256)
    values (receipt_id, duplicate_receipt.id, lower(p_sha256));

    update public.payment_requests
    set suspicious = true,
        suspicious_reason = 'duplicate_receipt',
        updated_at = now()
    where id = p_request_id;
  end if;

  update public.payment_requests
  set reuploaded_at = now(),
      updated_at = now()
  where id = p_request_id;

  insert into public.payment_audit_logs(
    payment_request_id,
    actor_id,
    action,
    metadata
  )
  values (
    p_request_id,
    auth.uid(),
    'receipt_registered',
    jsonb_build_object(
      'receipt_id', receipt_id,
      'receipt_version', version_number,
      'sha256', lower(p_sha256),
      'duplicate', found
    )
  );

  return receipt_id;
end;
$$;

revoke all on function public.register_payment_receipt(uuid, text, text, integer, text) from public;
grant execute on function public.register_payment_receipt(uuid, text, text, integer, text) to authenticated;

create or replace function public.create_payment_request(
  p_order_id uuid,
  p_amount numeric,
  p_note text,
  p_external_reference text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  o public.orders%rowtype;
  request_id uuid;
  account_type text;
  belongs_to_organization boolean;
begin
  if p_amount <= 0 or p_amount > 100000000 then
    raise exception 'invalid_amount';
  end if;
  if not exists (
    select 1
    from public.payment_invoices
    where order_id = p_order_id
      and buyer_id = auth.uid()
      and amount = p_amount
      and status = 'active'
  ) then
    raise exception 'invoice_amount_mismatch';
  end if;

  select * into o
  from public.orders
  where id = p_order_id
  for update;

  if not found then raise exception 'order_not_found'; end if;
  if o.buyer_id <> auth.uid() then raise exception 'not_order_owner'; end if;
  if o.developer_id is null or o.status not in ('accepted', 'in_progress', 'completed') then
    raise exception 'order_not_payable';
  end if;

  if exists (
    select 1
    from public.payment_requests
    where order_id = p_order_id
      and status in ('pending', 'verified')
  ) then
    raise exception 'active_payment_exists';
  end if;

  select exists (
    select 1
    from public.organization_members
    where user_id = auth.uid()
  )
  into belongs_to_organization;

  account_type := case
    when belongs_to_organization then 'organization'
    else 'buyer'
  end;

  insert into public.payment_requests(
    order_id,
    payer_id,
    payee_id,
    payer_account_type,
    amount,
    note,
    external_reference,
    status
  )
  values (
    p_order_id,
    auth.uid(),
    o.developer_id,
    account_type,
    p_amount,
    left(coalesce(p_note, ''), 500),
    nullif(trim(coalesce(p_external_reference, '')), ''),
    'pending'
  )
  returning id into request_id;

  insert into public.payment_audit_logs(
    payment_request_id,
    actor_id,
    action,
    new_status,
    metadata
  )
  values (
    request_id,
    auth.uid(),
    'payment_request_created',
    'pending',
    jsonb_build_object(
      'amount', p_amount,
      'external_reference', nullif(trim(coalesce(p_external_reference, '')), '')
    )
  );

  insert into public.payment_notifications(
    user_id,
    payment_request_id,
    type,
    title,
    body
  )
  values (
    auth.uid(),
    request_id,
    'payment_pending',
    'To‘lov so‘rovi yuborildi',
    'To‘lov chekingiz yuborildi. Administrator tekshirayotmoqda.'
  );

  return request_id;
end;
$$;

revoke all on function public.create_payment_request(uuid, numeric, text) from public;
revoke all on function public.create_payment_request(uuid, numeric, text, text) from public;
grant execute on function public.create_payment_request(uuid, numeric, text, text) to authenticated;

create or replace function public.verify_payment_request(p_request_id uuid)
returns public.payment_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  request public.payment_requests%rowtype;
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;

  select * into request
  from public.payment_requests
  where id = p_request_id
  for update;

  if not found then raise exception 'payment_request_not_found'; end if;
  if request.status <> 'pending' then raise exception 'payment_not_pending'; end if;
  if not exists (
    select 1
    from public.payment_receipts
    where payment_request_id = p_request_id
      and is_active
  ) then
    raise exception 'receipt_required';
  end if;

  insert into public.payment_verifications(
    payment_request_id,
    admin_id,
    result,
    reason
  )
  values (
    p_request_id,
    auth.uid(),
    'verified',
    null
  );

  insert into public.payment_commissions(
    payment_request_id,
    gross_amount,
    commission_amount,
    developer_amount
  )
  values (
    p_request_id,
    request.amount,
    round(request.amount * 0.10, 2),
    round(request.amount * 0.90, 2)
  );

  update public.payment_requests
  set status = 'verified',
      suspicious = false,
      suspicious_reason = null,
      updated_at = now()
  where id = p_request_id
  returning * into request;

  insert into public.payment_audit_logs(
    payment_request_id,
    actor_id,
    action,
    old_status,
    new_status,
    metadata
  )
  values (
    p_request_id,
    auth.uid(),
    'payment_verified',
    'pending',
    'verified',
    jsonb_build_object('admin_id', auth.uid())
  );

  insert into public.payment_notifications(
    user_id,
    payment_request_id,
    type,
    title,
    body
  )
  values
    (
      request.payer_id,
      p_request_id,
      'payment_verified',
      'To‘lov tasdiqlandi',
      'To‘lovingiz tekshirildi va tasdiqlandi.'
    ),
    (
      request.payee_id,
      p_request_id,
      'payment_verified',
      'To‘lovingiz tasdiqlandi',
      'Sollvara tomonidan to‘lovingiz tekshirildi va tasdiqlandi. Hisobingizni tekshiring.'
    );

  return request;
end;
$$;

revoke all on function public.verify_payment_request(uuid) from public;
grant execute on function public.verify_payment_request(uuid) to authenticated;

create or replace function public.reject_payment_request(p_request_id uuid, p_reason text)
returns public.payment_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  request public.payment_requests%rowtype;
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  if trim(coalesce(p_reason, '')) = '' then raise exception 'rejection_reason_required'; end if;

  select * into request
  from public.payment_requests
  where id = p_request_id
  for update;

  if not found then raise exception 'payment_request_not_found'; end if;
  if request.status <> 'pending' then raise exception 'payment_not_pending'; end if;

  insert into public.payment_verifications(
    payment_request_id,
    admin_id,
    result,
    reason
  )
  values (
    p_request_id,
    auth.uid(),
    'rejected',
    left(trim(p_reason), 1000)
  );

  update public.payment_requests
  set status = 'rejected',
      updated_at = now()
  where id = p_request_id
  returning * into request;

  insert into public.payment_audit_logs(
    payment_request_id,
    actor_id,
    action,
    old_status,
    new_status,
    metadata
  )
  values (
    p_request_id,
    auth.uid(),
    'payment_rejected',
    'pending',
    'rejected',
    jsonb_build_object('reason', left(trim(p_reason), 1000))
  );

  insert into public.payment_notifications(
    user_id,
    payment_request_id,
    type,
    title,
    body
  )
  values
    (
      request.payer_id,
      p_request_id,
      'payment_rejected',
      'To‘lov tasdiqlanmadi',
      'To‘lovingiz tasdiqlanmadi. Iltimos, pulni to‘g‘ri qabul qiluvchiga yuborganingizni va bank operatsiyasi muvaffaqiyatli yakunlanganini tekshiring.'
    ),
    (
      request.payee_id,
      p_request_id,
      'payment_rejected',
      'To‘lov rad etildi',
      'So‘ralgan to‘lov administrator tomonidan rad etildi.'
    );

  return request;
end;
$$;

revoke all on function public.reject_payment_request(uuid, text) from public;
grant execute on function public.reject_payment_request(uuid, text) to authenticated;

create or replace function public.mark_payment_suspicious(p_request_id uuid, p_reason text)
returns public.payment_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  request public.payment_requests%rowtype;
begin
  if not public.is_admin() then raise exception 'admin_only'; end if;
  if trim(coalesce(p_reason, '')) = '' then raise exception 'reason_required'; end if;

  select * into request
  from public.payment_requests
  where id = p_request_id
  for update;

  if not found then raise exception 'payment_request_not_found'; end if;

  update public.payment_requests
  set suspicious = true,
      suspicious_reason = left(trim(p_reason), 1000),
      updated_at = now()
  where id = p_request_id
  returning * into request;

  insert into public.payment_audit_logs(
    payment_request_id,
    actor_id,
    action,
    old_status,
    new_status,
    metadata
  )
  values (
    p_request_id,
    auth.uid(),
    'payment_marked_suspicious',
    request.status,
    request.status,
    jsonb_build_object('reason', left(trim(p_reason), 1000))
  );

  return request;
end;
$$;

revoke all on function public.mark_payment_suspicious(uuid, text) from public;
grant execute on function public.mark_payment_suspicious(uuid, text) to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'payment_requests'
  ) then
    alter publication supabase_realtime add table public.payment_requests;
  end if;
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'payment_notifications'
  ) then
    alter publication supabase_realtime add table public.payment_notifications;
  end if;
end;
$$;
