-- Migration: idempotent ingestion and Google scopes
-- Requires 20261127_clever_email_sync_and_memory.sql.

-- One transaction per source (e.g. one bank email), even with concurrent requests.
CREATE UNIQUE INDEX IF NOT EXISTS uq_transactions_user_source_key
  ON public.transactions (user_id, (metadata->>'sourceKey'))
  WHERE metadata->>'sourceKey' IS NOT NULL;

-- Granted OAuth scopes, to tell a Drive-only link apart from Gmail access.
ALTER TABLE public.google_tokens ADD COLUMN IF NOT EXISTS scope text;

-- Discard sample emails that were queued into accounts that are not in demo mode.
UPDATE public.pending_email_transactions p
  SET status = 'REJECTED'
  FROM public.profiles pr
  WHERE pr.id = p.user_id
    AND p.status = 'PENDING'
    AND p.external_email_id LIKE 'msg\_clever\_%'
    AND COALESCE(pr.demo_mode_active, false) = false;

-- Review sample movements already approved before this fix (delete them from the app):
-- SELECT id, user_id, description, amount, transaction_date FROM public.transactions
--   WHERE metadata->>'externalEmailId' LIKE 'msg\_clever\_%';
