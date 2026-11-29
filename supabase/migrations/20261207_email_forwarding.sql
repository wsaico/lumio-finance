-- Reenvío de avisos bancarios: cada usuario tiene una dirección secreta <alias>@in.kolqi.app.
-- Lo escribe solo el servidor (service role); el usuario puede leer la suya.
create table if not exists public.email_forward_aliases (
  user_id uuid primary key references auth.users (id) on delete cascade,
  alias text not null unique check (alias ~ '^[a-z0-9]{10,32}$'),
  -- Código y enlace que manda Gmail para confirmar la dirección de reenvío
  gmail_confirmation_code text,
  gmail_confirmation_url text,
  gmail_confirmation_at timestamptz,
  last_received_at timestamptz,
  received_count integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.email_forward_aliases enable row level security;

drop policy if exists email_forward_aliases_read_own on public.email_forward_aliases;
create policy email_forward_aliases_read_own on public.email_forward_aliases
  for select to authenticated
  using (user_id = (select auth.uid()));
