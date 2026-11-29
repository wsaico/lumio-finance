-- Empresa: finanzas separadas de las personales. APLICADA el 2026-11-28.
create table public.business_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 80),
  created_at timestamptz not null default now()
);
alter table public.business_profiles enable row level security;
create policy business_profiles_own on public.business_profiles
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter table public.accounts
  add column if not exists profile_scope varchar not null default 'PERSONAL'
  check (profile_scope in ('PERSONAL','BUSINESS'));
