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
  belongs_to_organization boolean;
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

drop table if exists public.demo_payments cascade;
drop table if exists public.demo_developer_cards cascade;
