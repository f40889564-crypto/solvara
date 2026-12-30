create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  developer_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(order_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.demo_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  payer_id uuid not null references auth.users(id) on delete cascade,
  payee_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'UZS' check (currency = 'UZS'),
  status text not null default 'demo_pending' check (status in ('demo_pending', 'demo_paid', 'demo_cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.demo_developer_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  card_holder text not null check (char_length(trim(card_holder)) between 2 and 80),
  card_last4 text not null check (card_last4 ~ '^[0-9]{4}$'),
  card_expiry text not null check (card_expiry ~ '^(0[1-9]|1[0-2])/([0-9]{2})$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.demo_payments enable row level security;
alter table public.demo_developer_cards enable row level security;

create policy "conversations_participants_select"
on public.conversations for select to authenticated
using (buyer_id = auth.uid() or developer_id = auth.uid());

create policy "conversations_participants_insert"
on public.conversations for insert to authenticated
with check (
  developer_id = auth.uid()
  and exists (
    select 1 from public.orders o
    where o.id = order_id
      and o.buyer_id = buyer_id
      and o.developer_id = auth.uid()
      and o.status in ('accepted', 'in_progress')
  )
);

create policy "messages_participants_select"
on public.messages for select to authenticated
using (
  exists (
    select 1 from public.conversations c
    where c.id = conversation_id
      and (c.buyer_id = auth.uid() or c.developer_id = auth.uid())
  )
);

create policy "messages_sender_insert"
on public.messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id
      and (c.buyer_id = auth.uid() or c.developer_id = auth.uid())
  )
);

create policy "demo_payments_participants_select"
on public.demo_payments for select to authenticated
using (payer_id = auth.uid() or payee_id = auth.uid());

create policy "demo_payments_payer_insert"
on public.demo_payments for insert to authenticated
with check (
  payer_id = auth.uid()
  and exists (
    select 1 from public.orders o
    where o.id = order_id
      and o.buyer_id = auth.uid()
      and o.developer_id = payee_id
      and o.status in ('accepted', 'in_progress', 'completed')
  )
);

create policy "demo_payments_payer_update"
on public.demo_payments for update to authenticated
using (payer_id = auth.uid())
with check (payer_id = auth.uid());

create policy "demo_developer_cards_owner_select"
on public.demo_developer_cards for select to authenticated
using (user_id = auth.uid());

create policy "demo_developer_cards_owner_insert"
on public.demo_developer_cards for insert to authenticated
with check (user_id = auth.uid());

create policy "demo_developer_cards_owner_update"
on public.demo_developer_cards for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create index if not exists conversations_buyer_idx on public.conversations(buyer_id, updated_at desc);
create index if not exists conversations_developer_idx on public.conversations(developer_id, updated_at desc);
create index if not exists messages_conversation_idx on public.messages(conversation_id, created_at);
create index if not exists demo_payments_payer_idx on public.demo_payments(payer_id, created_at desc);
