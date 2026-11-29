-- Permiso de solo lectura de Outlook / Hotmail (Microsoft Graph), igual que google_tokens para Gmail
create table if not exists public.microsoft_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  access_token text not null,
  refresh_token text,
  expiry_date timestamptz not null,
  email text,
  scope text,
  updated_at timestamptz not null default now()
);

alter table public.microsoft_tokens enable row level security;

drop policy if exists microsoft_tokens_own on public.microsoft_tokens;
create policy microsoft_tokens_own on public.microsoft_tokens
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
