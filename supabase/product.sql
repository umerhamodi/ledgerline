-- Apply lead_capture.sql first. Run as an administrator in the dedicated project.
begin;
create table if not exists public.launch_owner (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 singleton boolean not null default true unique check (singleton)
);
alter table public.launch_owner enable row level security;
revoke all on public.launch_owner from public, anon, authenticated;
grant select on public.launch_owner to authenticated;
drop policy if exists owner_sees_own_identity on public.launch_owner;
create policy owner_sees_own_identity on public.launch_owner for select to authenticated using (owner_id = (select auth.uid()));

grant select on public.leads to authenticated;
drop policy if exists launch_owner_reads_leads on public.leads;
create policy launch_owner_reads_leads on public.leads for select to authenticated using
 (exists (select 1 from public.launch_owner where owner_id = (select auth.uid())));

create table if not exists public.launch_settings (
 owner_id uuid primary key references public.launch_owner(owner_id) on delete cascade,
 checked jsonb not null default '[]' check (jsonb_typeof(checked)='array' and jsonb_array_length(checked)<=12),
 visitors integer not null default 0 check (visitors between 0 and 100000000),
 live_url text not null default '' check (length(live_url)<=500 and (live_url='' or live_url like 'https://%'))
);
alter table public.launch_settings enable row level security;
revoke all on public.launch_settings from public, anon, authenticated;
grant select,insert,update on public.launch_settings to authenticated;
drop policy if exists owner_launch_settings on public.launch_settings;
create policy owner_launch_settings on public.launch_settings for all to authenticated
 using (owner_id = (select auth.uid()) and exists (select 1 from public.launch_owner where owner_id = (select auth.uid())))
 with check (owner_id = (select auth.uid()) and exists (select 1 from public.launch_owner where owner_id = (select auth.uid())));

create table if not exists public.audits (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 period_start date not null,
 period_end date not null check (period_end > period_start),
 report jsonb not null check (jsonb_typeof(report)='object'),
 schema_version text not null
);
create index if not exists audits_owner_time on public.audits(owner_id,created_at desc);
alter table public.audits enable row level security;
revoke all on public.audits from public, anon, authenticated;
grant select,delete on public.audits to authenticated;
grant all on public.audits to service_role;
drop policy if exists owner_reads_audits on public.audits;
create policy owner_reads_audits on public.audits for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists owner_deletes_audits on public.audits;
create policy owner_deletes_audits on public.audits for delete to authenticated using (owner_id = (select auth.uid()));

create table if not exists public.audit_quota (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 bucket timestamptz not null,
 used integer not null check (used between 1 and 5)
);
alter table public.audit_quota enable row level security;
revoke all on public.audit_quota from public, anon, authenticated;
grant select,insert,update on public.audit_quota to service_role;
create or replace function public.consume_audit_quota(p_owner uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare bucket_now timestamptz := date_trunc('hour', now()); accepted int;
begin
 insert into public.audit_quota(owner_id,bucket,used) values (p_owner,bucket_now,1)
 on conflict(owner_id) do update set bucket=bucket_now,
   used=case when audit_quota.bucket=bucket_now then audit_quota.used+1 else 1 end
 where audit_quota.bucket<>bucket_now or audit_quota.used<5 returning used into accepted;
 return accepted is not null;
end;
$$;
revoke all on function public.consume_audit_quota(uuid) from public, anon, authenticated;
grant execute on function public.consume_audit_quota(uuid) to service_role;

create table if not exists public.validation_events (
 id uuid primary key default gen_random_uuid(),
 kind text not null check (kind in ('pricing_viewed','checkout_clicked')),
 created_at timestamptz not null default now()
);
alter table public.validation_events enable row level security;
revoke all on public.validation_events from public, anon, authenticated;
grant insert(kind) on public.validation_events to anon,authenticated;
grant select on public.validation_events to authenticated;
drop policy if exists create_validation_event on public.validation_events;
create policy create_validation_event on public.validation_events for insert to anon,authenticated with check (true);
drop policy if exists read_validation_event on public.validation_events;
create policy read_validation_event on public.validation_events for select to authenticated
 using (exists (select 1 from public.launch_owner where owner_id = (select auth.uid())));
commit;
