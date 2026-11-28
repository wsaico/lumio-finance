-- Migration: Clever Email Sync, Pending Inbox, Memory Rules, Profile Scopes & Account Grouping
-- Timestamp: 2026-11-27

-- 1. Memory Rules Table
CREATE TABLE IF NOT EXISTS public.memory_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  natural_phrase text,
  condition_field varchar NOT NULL DEFAULT 'VENDOR', -- VENDOR, CARD_DIGITS, KEYWORD, CATEGORY, TX_TYPE, AMOUNT_GT, AMOUNT_LT
  condition_operator varchar NOT NULL DEFAULT 'CONTAINS', -- CONTAINS, EQUALS, GT, LT
  condition_value text NOT NULL,
  target_category_id uuid,
  target_category_name text NOT NULL DEFAULT 'Otros',
  target_profile varchar NOT NULL DEFAULT 'UNDEFINED', -- UNDEFINED, PERSONAL, BUSINESS
  auto_apply boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  times_applied int4 NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_memory_rules_user_id ON public.memory_rules(user_id);

ALTER TABLE public.memory_rules ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own memory_rules" ON public.memory_rules
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Pending Email Transactions Table
CREATE TABLE IF NOT EXISTS public.pending_email_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  external_email_id text NOT NULL,
  bank_id varchar NOT NULL,
  bank_name text NOT NULL,
  vendor text NOT NULL,
  description text,
  amount numeric NOT NULL,
  currency_code varchar NOT NULL DEFAULT 'PEN',
  transaction_type varchar NOT NULL DEFAULT 'EXPENSE', -- EXPENSE, INCOME, CARD_PAYMENT
  card_last_four varchar,
  source_label text,
  suggested_category_id uuid,
  suggested_category_name text NOT NULL DEFAULT 'Otros',
  suggested_category_color text DEFAULT '#7C3AED',
  suggested_category_icon text DEFAULT 'tag',
  profile_scope varchar NOT NULL DEFAULT 'PERSONAL', -- PERSONAL, BUSINESS
  transaction_date timestamptz NOT NULL DEFAULT now(),
  status varchar NOT NULL DEFAULT 'PENDING', -- PENDING, APPROVED, REJECTED
  raw_snippet text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, external_email_id)
);

CREATE INDEX IF NOT EXISTS idx_pending_email_tx_user_status ON public.pending_email_transactions(user_id, status);

ALTER TABLE public.pending_email_transactions ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own pending_email_transactions" ON public.pending_email_transactions
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. Extend Existing Tables (Profile Scope, Hands-Free, Dynamic Budgets, Account Grouping)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS hands_free_mode boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS selected_banks text[] DEFAULT ARRAY['bcp','interbank','bbva','scotiabank','yape','plin'],
  ADD COLUMN IF NOT EXISTS custom_bank_emails text[] DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS disabled_category_ids text[] DEFAULT ARRAY[]::text[];

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS profile_scope varchar NOT NULL DEFAULT 'PERSONAL';

ALTER TABLE public.budgets
  ADD COLUMN IF NOT EXISTS is_dynamic boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS auto_renew boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS profile_scope varchar NOT NULL DEFAULT 'PERSONAL';

ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS parent_account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL;
