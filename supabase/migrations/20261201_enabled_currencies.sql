-- Monedas que el usuario tiene activas ("Habilitar moneda"). PENDIENTE DE APLICAR.
alter table public.profiles
    add column if not exists enabled_currencies text[] not null default array['PEN', 'USD']
    constraint profiles_enabled_currencies_size check (cardinality(enabled_currencies) between 1 and 10);
