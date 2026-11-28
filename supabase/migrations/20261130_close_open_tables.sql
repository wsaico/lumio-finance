-- Migration: close tables exposed to the public API without RLS
-- None of these statements changes or deletes data.

-- 1. Reference data. The app has no per-user exchange rates yet: signed-in users
--    keep reading and adding them (manual rate and sync), but can no longer
--    edit or delete history. Anonymous access is removed.
ALTER TABLE public.currencies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "currencies_read" ON public.currencies;
CREATE POLICY "currencies_read" ON public.currencies
  FOR SELECT TO authenticated USING (true);

ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "exchange_rates_read" ON public.exchange_rates;
CREATE POLICY "exchange_rates_read" ON public.exchange_rates
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "exchange_rates_insert" ON public.exchange_rates;
CREATE POLICY "exchange_rates_insert" ON public.exchange_rates
  FOR INSERT TO authenticated WITH CHECK (rate > 0 AND from_currency <> to_currency);

-- 2. Subcategories: a SELECT policy already exists (global + own). Writes only
--    under the user's own categories.
ALTER TABLE public.subcategories ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_subcategories_expense ON public.subcategories (expense_category_id);
CREATE INDEX IF NOT EXISTS idx_subcategories_income ON public.subcategories (income_category_id);

DROP POLICY IF EXISTS "subcategories_insert_own" ON public.subcategories;
CREATE POLICY "subcategories_insert_own" ON public.subcategories
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.expense_categories c
            WHERE c.id = expense_category_id AND c.user_id = (SELECT auth.uid()))
    OR EXISTS (SELECT 1 FROM public.income_categories c
            WHERE c.id = income_category_id AND c.user_id = (SELECT auth.uid()))
  );
DROP POLICY IF EXISTS "subcategories_update_own" ON public.subcategories;
CREATE POLICY "subcategories_update_own" ON public.subcategories
  FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM public.expense_categories c
            WHERE c.id = expense_category_id AND c.user_id = (SELECT auth.uid()))
    OR EXISTS (SELECT 1 FROM public.income_categories c
            WHERE c.id = income_category_id AND c.user_id = (SELECT auth.uid()))
  );
DROP POLICY IF EXISTS "subcategories_delete_own" ON public.subcategories;
CREATE POLICY "subcategories_delete_own" ON public.subcategories
  FOR DELETE TO authenticated USING (
    EXISTS (SELECT 1 FROM public.expense_categories c
            WHERE c.id = expense_category_id AND c.user_id = (SELECT auth.uid()))
    OR EXISTS (SELECT 1 FROM public.income_categories c
            WHERE c.id = income_category_id AND c.user_id = (SELECT auth.uid()))
  );

-- 3. Loan installments: the ownership policy exists, RLS was never switched on.
ALTER TABLE public.loan_installments ENABLE ROW LEVEL SECURITY;

-- 4. Child tables owned through their parent.
ALTER TABLE public.budget_lines ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "budget_lines_own" ON public.budget_lines;
CREATE POLICY "budget_lines_own" ON public.budget_lines
  FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.budgets b
            WHERE b.id = budget_id AND b.user_id = (SELECT auth.uid()))
  );

ALTER TABLE public.credit_card_purchases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "credit_card_purchases_own" ON public.credit_card_purchases;
CREATE POLICY "credit_card_purchases_own" ON public.credit_card_purchases
  FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.credit_cards c
            WHERE c.id = credit_card_id AND c.user_id = (SELECT auth.uid()))
  );

ALTER TABLE public.installment_schedule ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "installment_schedule_own" ON public.installment_schedule;
CREATE POLICY "installment_schedule_own" ON public.installment_schedule
  FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.credit_card_purchases p
            JOIN public.credit_cards c ON c.id = p.credit_card_id
            WHERE p.id = purchase_id AND c.user_id = (SELECT auth.uid()))
  );

-- 5. Tables with their own user_id.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'liquidations', 'petty_cash_settlements', 'petty_cash_replenishments',
    'petty_cash_audits', 'petty_cash_transfers'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "lumio_isolation_all" ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY "lumio_isolation_all" ON public.%I FOR ALL TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()))',
      t
    );
  END LOOP;
END $$;

-- 6. SECURITY DEFINER functions that must not be callable through the public API.
--    Triggers keep working: EXECUTE is not checked when a trigger fires.
--    is_lumio_admin stays callable because RLS policies use it.
REVOKE EXECUTE ON FUNCTION public.recalculate_all_account_balances() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_account_balance_on_transaction() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_valid_category_for_user(uuid, uuid) FROM PUBLIC, anon, authenticated;

ALTER FUNCTION public.recalculate_all_account_balances() SET search_path = public;
ALTER FUNCTION public.update_account_balance_on_transaction() SET search_path = public;

-- 7. The balance trigger updates whatever account a movement names, bypassing RLS.
--    Reject movements that point at another user's account.
CREATE OR REPLACE FUNCTION public.assert_transaction_accounts_owned()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.accounts a
    WHERE a.id IN (NEW.account_id, NEW.transfer_to_account_id)
      AND a.user_id <> NEW.user_id
  ) THEN
    RAISE EXCEPTION 'account does not belong to the transaction owner'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.assert_transaction_accounts_owned() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS assert_transaction_accounts_owned ON public.transactions;
CREATE TRIGGER assert_transaction_accounts_owned
  BEFORE INSERT OR UPDATE OF user_id, account_id, transfer_to_account_id ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.assert_transaction_accounts_owned();
