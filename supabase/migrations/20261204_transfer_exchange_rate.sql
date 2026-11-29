-- Transferencias entre cuentas de distinta moneda: la cuenta destino recibe el
-- monto convertido (amount * exchange_rate). Antes recibía el mismo número:
-- pasar US$ 100 a una cuenta en soles sumaba S/ 100.
-- exchange_rate vale 1 por defecto, así que las transferencias en la misma moneda no cambian.

create or replace function public.update_account_balance_on_transaction()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
    old_dest numeric;
    new_dest numeric;
begin
    if tg_op in ('UPDATE', 'DELETE') then
        old_dest := old.amount * coalesce(nullif(old.exchange_rate, 0), 1);
        if old.transaction_type = 'INCOME' then
            update accounts set current_balance = current_balance - old.amount,
                used_balance = case when account_type = 'CREDIT_CARD' then coalesce(used_balance, 0) + old.amount else used_balance end
            where id = old.account_id;
        elsif old.transaction_type = 'EXPENSE' then
            update accounts set current_balance = current_balance + old.amount,
                used_balance = case when account_type = 'CREDIT_CARD' then coalesce(used_balance, 0) - old.amount else used_balance end
            where id = old.account_id;
        elsif old.transaction_type = 'TRANSFER' then
            update accounts set current_balance = current_balance + old.amount,
                used_balance = case when account_type = 'CREDIT_CARD' then coalesce(used_balance, 0) - old.amount else used_balance end
            where id = old.account_id;
            if old.transfer_to_account_id is not null then
                update accounts set current_balance = current_balance - old_dest,
                    used_balance = case when account_type = 'CREDIT_CARD' then coalesce(used_balance, 0) + old_dest else used_balance end
                where id = old.transfer_to_account_id;
            end if;
        end if;
    end if;

    if tg_op in ('INSERT', 'UPDATE') then
        new_dest := new.amount * coalesce(nullif(new.exchange_rate, 0), 1);
        if new.transaction_type = 'INCOME' then
            update accounts set current_balance = current_balance + new.amount,
                used_balance = case when account_type = 'CREDIT_CARD' then coalesce(used_balance, 0) - new.amount else used_balance end
            where id = new.account_id;
        elsif new.transaction_type = 'EXPENSE' then
            update accounts set current_balance = current_balance - new.amount,
                used_balance = case when account_type = 'CREDIT_CARD' then coalesce(used_balance, 0) + new.amount else used_balance end
            where id = new.account_id;
        elsif new.transaction_type = 'TRANSFER' then
            update accounts set current_balance = current_balance - new.amount,
                used_balance = case when account_type = 'CREDIT_CARD' then coalesce(used_balance, 0) + new.amount else used_balance end
            where id = new.account_id;
            if new.transfer_to_account_id is not null then
                update accounts set current_balance = current_balance + new_dest,
                    used_balance = case when account_type = 'CREDIT_CARD' then coalesce(used_balance, 0) - new_dest else used_balance end
                where id = new.transfer_to_account_id;
            end if;
        end if;
    end if;

    return null;
end;
$function$;
