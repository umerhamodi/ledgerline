begin;
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) between 3 and 254 and email = lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  created_at timestamptz not null default now(),
  source text not null check (source in ('hero','example','final','pricing')),
  pricing_tier text,
  constraint valid_tier check (
   (source = 'pricing' and pricing_tier is not null and pricing_tier in ('One-Time Audit','Monitoring','Portfolio'))
   or (source <> 'pricing' and pricing_tier is null)
  )
);
alter table public.leads enable row level security;
revoke all on table public.leads from public, anon, authenticated;
grant insert(email,source,pricing_tier) on table public.leads to anon, authenticated;
drop policy if exists public_signup_only on public.leads;
create policy public_signup_only on public.leads for insert to anon, authenticated with check (true);
commit;
