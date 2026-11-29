-- Cada usuario tiene sus propios tipos de cambio. Antes la tabla era común:
-- la tasa manual de una persona cambiaba las conversiones de todas.
-- Las filas sin dueño (antiguas) quedan como referencia de solo lectura.

alter table public.exchange_rates
    add column if not exists user_id uuid references auth.users(id) on delete cascade default auth.uid();

create index if not exists exchange_rates_user_pair_idx
    on public.exchange_rates (user_id, from_currency, to_currency, effective_date desc);

drop policy if exists exchange_rates_read on public.exchange_rates;
drop policy if exists exchange_rates_insert on public.exchange_rates;
drop policy if exists exchange_rates_delete on public.exchange_rates;

create policy exchange_rates_read on public.exchange_rates
    for select to authenticated
    using (user_id is null or user_id = (select auth.uid()));

create policy exchange_rates_insert on public.exchange_rates
    for insert to authenticated
    with check (
        user_id = (select auth.uid())
        and rate > 0
        and from_currency <> to_currency
    );

create policy exchange_rates_delete on public.exchange_rates
    for delete to authenticated
    using (user_id = (select auth.uid()));
