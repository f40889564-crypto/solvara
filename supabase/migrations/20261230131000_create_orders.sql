create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete cascade,
  developer_id uuid references auth.users(id) on delete set null,
  title text not null check (char_length(trim(title)) >= 3),
  description text not null check (char_length(trim(description)) >= 10),
  status text not null default 'open' check (status in ('open', 'accepted', 'in_progress', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders enable row level security;

create policy "orders_select_visible"
on public.orders for select to authenticated
using (status = 'open' or buyer_id = auth.uid() or developer_id = auth.uid());

create policy "orders_insert_buyer"
on public.orders for insert to authenticated
with check (buyer_id = auth.uid());

create policy "orders_accept_open"
on public.orders for update to authenticated
using (status = 'open')
with check (developer_id = auth.uid() and status = 'accepted');

create policy "orders_update_developer"
on public.orders for update to authenticated
using (developer_id = auth.uid())
with check (developer_id = auth.uid());

create policy "orders_update_buyer"
on public.orders for update to authenticated
using (buyer_id = auth.uid())
with check (buyer_id = auth.uid());

create or replace function public.protect_order_ids()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.buyer_id is distinct from new.buyer_id then
    raise exception 'buyer_id is immutable';
  end;
  if old.developer_id is not null and old.developer_id is distinct from new.developer_id then
    raise exception 'developer_id is immutable after acceptance';
  end;
  return new;
end;
$$;

create trigger protect_order_ids_before_update
before update on public.orders
for each row execute function public.protect_order_ids();
