-- Apply in a controlled environment; Director account provisioning must be separately verified.
create table if not exists public.director_hub_items (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users(id),
 kind text not null check (kind in ('account','buyer','feedback','team','growth','campaign')),
 title text not null check (length(trim(title)) between 1 and 240),
 agent_name text, lead_key text, lp_name text,
 status text not null default 'Action Required' check (status in ('Action Required','Awaiting Response','Scheduled','Complete','Lost','Paused')),
 due_date date, notes text not null default '', details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check (jsonb_typeof(details)='object')
);
alter table public.director_hub_items enable row level security;
alter table public.director_hub_items force row level security;
revoke all on public.director_hub_items from public, anon, authenticated;
grant select,insert,update on public.director_hub_items to authenticated;
create policy director_hub_read on public.director_hub_items for select to authenticated using (owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'director_hub')='true');
create policy director_hub_insert on public.director_hub_items for insert to authenticated with check (owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'director_hub')='true');
create policy director_hub_update on public.director_hub_items for update to authenticated using (owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'director_hub')='true') with check (owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'director_hub')='true');
create index if not exists director_hub_owner_due on public.director_hub_items(owner_id,due_date,status);
create unique index if not exists director_hub_buyer_reference on public.director_hub_items(owner_id,lead_key) where kind='buyer' and lead_key is not null;