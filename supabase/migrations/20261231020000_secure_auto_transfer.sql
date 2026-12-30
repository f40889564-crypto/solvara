drop policy if exists orders_accept_open on public.orders;
drop policy if exists orders_update_developer on public.orders;
drop policy if exists orders_update_buyer on public.orders;

drop trigger if exists protect_order_ids_before_update on public.orders;

create or replace function public.accept_order(p_order_id uuid)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.orders%rowtype;
begin
  select * into result
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'order_not_found';
  end if;
  if result.status <> 'open' then
    raise exception 'order_not_open';
  end if;
  if result.developer_id is not null then
    raise exception 'order_already_assigned';
  end if;

  update public.orders
  set developer_id = auth.uid(),
      status = 'accepted',
      updated_at = now()
  where id = p_order_id
  returning * into result;

  return result;
end;
$$;

revoke all on function public.accept_order(uuid) from public;
grant execute on function public.accept_order(uuid) to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create table if not exists public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  payer_id uuid not null references auth.users(id) on delete restrict,
  payee_id uuid not null references auth.users(id) on delete restrict,
  payer_account_type text not null check (payer_account_type in ('buyer', 'developer', 'organization')),
  amount numeric(12,2) not null check (amount > 0),
  note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_receipts (
  id uuid primary key default gen_random_uuid(),
  payment_request_id uuid not null unique references public.payment_requests(id) on delete cascade,
  storage_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  sha256 text not null check (char_length(sha256) = 64),
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_verifications (
  id uuid primary key default gen_random_uuid(),
  payment_request_id uuid not null unique references public.payment_requests(id) on delete cascade,
  admin_id uuid not null references auth.users(id) on delete restrict,
  result text not null check (result in ('verified', 'rejected')),
  reason text,
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.payment_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  payment_request_id uuid not null references public.payment_requests(id) on delete cascade,
  type text not null check (type in ('payment_pending', 'payment_verified', 'payment_rejected')),
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.payment_commissions (
  id uuid primary key default gen_random_uuid(),
  payment_request_id uuid not null unique references public.payment_requests(id) on delete cascade,
  gross_amount numeric(12,2) not null check (gross_amount > 0),
  commission_amount numeric(12,2) not null check (commission_amount >= 0),
  developer_amount numeric(12,2) not null check (developer_amount >= 0),
  currency text not null default 'UZS' check (currency = 'UZS'),
  created_at timestamptz not null default now()
);

create unique index if not exists payment_requests_active_order_uidx
on public.payment_requests(order_id)
where status in ('pending', 'verified');

create index if not exists payment_requests_payer_idx
on public.payment_requests(payer_id, created_at desc);
create index if not exists payment_requests_payee_idx
on public.payment_requests(payee_id, created_at desc);
create index if not exists payment_notifications_user_idx
on public.payment_notifications(user_id, created_at desc);

alter table public.payment_requests enable row level security;
alter table public.payment_receipts enable row level security;
alter table public.payment_verifications enable row level security;
alter table public.payment_notifications enable row level security;
alter table public.payment_commissions enable row level security;

create policy "payment_requests_participant_select"
on public.payment_requests for select to authenticated
using (payer_id = auth.uid() or payee_id = auth.uid() or public.is_admin());

create policy "payment_receipts_participant_select"
on public.payment_receipts for select to authenticated
using (
  public.is_admin()
  or exists (
    select 1
    from public.payment_requests r
    where r.id = payment_request_id
      and (r.payer_id = auth.uid() or r.payee_id = auth.uid())
  )
);

create policy "payment_verifications_admin_select"
on public.payment_verifications for select to authenticated
using (public.is_admin());

create policy "payment_notifications_owner_select"
on public.payment_notifications for select to authenticated
using (user_id = auth.uid());

create policy "payment_commissions_participant_select"
on public.payment_commissions for select to authenticated
using (
  public.is_admin()
  or exists (
    select 1
    from public.payment_requests r
    where r.id = payment_request_id
      and (r.payer_id = auth.uid() or r.payee_id = auth.uid())
  )
);

create policy "payment_notifications_owner_update"
on public.payment_notifications for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create or replace function public.create_payment_request(
  p_order_id uuid,
  p_amount numeric,
  p_note text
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
begin
  if p_amount <= 0 or p_amount > 100000000 then
    raise exception 'invalid_amount';
  end if;

  select * into o
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'order_not_found';
  end if;
  if o.buyer_id <> auth.uid() then
    raise exception 'not_order_owner';
  end if;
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

  account_type := coalesce(
    auth.jwt() -> 'user_metadata' ->> 'account_type',
    'buyer'
  );
  if account_type not in ('buyer', 'developer', 'organization') then
    account_type := 'buyer';
  end if;

  insert into public.payment_requests (
    order_id,
    payer_id,
    payee_id,
    payer_account_type,
    amount,
    note
  )
  values (
    p_order_id,
    auth.uid(),
    o.developer_id,
    account_type,
    p_amount,
    left(coalesce(p_note, ''), 500)
  )
  returning id into request_id;

  insert into public.payment_notifications (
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
grant execute on function public.create_payment_request(uuid, numeric, text) to authenticated;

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
  expected_prefix text;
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
  if request.status <> 'pending' then
    raise exception 'payment_not_pending';
  end if;
  if exists (
    select 1
    from public.payment_receipts
    where payment_request_id = p_request_id
  ) then
    raise exception 'receipt_already_registered';
  end if;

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
  if char_length(p_sha256) <> 64 then
    raise exception 'invalid_receipt_hash';
  end if;

  insert into public.payment_receipts (
    payment_request_id,
    storage_path,
    mime_type,
    size_bytes,
    sha256,
    uploaded_by
  )
  values (
    p_request_id,
    p_storage_path,
    p_mime_type,
    p_size_bytes,
    lower(p_sha256),
    auth.uid()
  )
  returning id into receipt_id;

  return receipt_id;
end;
$$;

revoke all on function public.register_payment_receipt(uuid, text, text, integer, text) from public;
grant execute on function public.register_payment_receipt(uuid, text, text, integer, text) to authenticated;

create or replace function public.verify_payment_request(p_request_id uuid)
returns public.payment_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  request public.payment_requests%rowtype;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;

  select * into request
  from public.payment_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'payment_request_not_found';
  end if;
  if request.status <> 'pending' then
    raise exception 'payment_not_pending';
  end if;
  if not exists (
    select 1
    from public.payment_receipts
    where payment_request_id = p_request_id
  ) then
    raise exception 'receipt_required';
  end if;

  insert into public.payment_verifications (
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

  insert into public.payment_commissions (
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
      updated_at = now()
  where id = p_request_id
  returning * into request;

  insert into public.payment_notifications (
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

create or replace function public.reject_payment_request(
  p_request_id uuid,
  p_reason text
)
returns public.payment_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  request public.payment_requests%rowtype;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;

  if trim(coalesce(p_reason, '')) = '' then
    raise exception 'rejection_reason_required';
  end if;

  select * into request
  from public.payment_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'payment_request_not_found';
  end if;
  if request.status <> 'pending' then
    raise exception 'payment_not_pending';
  end if;

  insert into public.payment_verifications (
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

  insert into public.payment_notifications (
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

insert into storage.buckets (id, name, public)
values ('payment_receipts', 'payment_receipts', false)
on conflict (id) do update set public = false;

drop policy if exists "payment_receipts_upload" on storage.objects;
drop policy if exists "payment_receipts_read" on storage.objects;

create policy "payment_receipts_upload"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'payment_receipts'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1
    from public.payment_requests r
    where r.id::text = (storage.foldername(name))[2]
      and r.payer_id = auth.uid()
      and r.status = 'pending'
  )
);

create policy "payment_receipts_read"
on storage.objects for select to authenticated
using (
  bucket_id = 'payment_receipts'
  and exists (
    select 1
    from public.payment_receipts r
    join public.payment_requests p on p.id = r.payment_request_id
    where r.storage_path = storage.objects.name
      and (public.is_admin() or p.payer_id = auth.uid() or p.payee_id = auth.uid())
  )
);

drop policy if exists "demo_payments_payer_update" on public.demo_payments;
