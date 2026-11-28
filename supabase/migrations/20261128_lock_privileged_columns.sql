-- Migration: block self-service privilege escalation
-- Requires 20261121_saas_commercial_foundation.sql (profiles.role/plan_tier, is_lumio_admin, payment_orders).
--
-- RLS only limits WHICH rows a user can write, not which columns. Without this,
-- any signed-in user can set role = 'ADMIN' or plan_tier = 'PREMIUM' on their own profile.

-- SECURITY INVOKER on purpose: current_user must be the caller's role.
CREATE OR REPLACE FUNCTION public.protect_profile_privileges()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Service role, migrations and SECURITY DEFINER functions (handle_new_user) are trusted.
  IF current_user NOT IN ('anon', 'authenticated') OR public.is_lumio_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.role := 'USER';
    NEW.plan_tier := 'FREE';
    NEW.trial_started_at := now();
    NEW.trial_ends_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.plan_tier IS DISTINCT FROM OLD.plan_tier
     OR NEW.trial_started_at IS DISTINCT FROM OLD.trial_started_at
     OR NEW.trial_ends_at IS DISTINCT FROM OLD.trial_ends_at THEN
    RAISE EXCEPTION 'role, plan and trial fields can only be changed by the server'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_privileges ON public.profiles;
CREATE TRIGGER protect_profile_privileges
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileges();

-- Users may only create orders that are still waiting for review.
DROP POLICY IF EXISTS "payment_orders_insert_own" ON public.payment_orders;
CREATE POLICY "payment_orders_insert_own" ON public.payment_orders
  FOR INSERT WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status = 'PENDING_VERIFICATION'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
  );

-- Verification (run in the SQL editor after applying).
-- Policies are OR-ed: any extra permissive policy created by hand would widen access.
-- SELECT tablename, policyname, cmd FROM pg_policies
--   WHERE schemaname = 'public' AND tablename IN ('profiles','user_subscriptions','payment_orders');
-- Review accounts that may already have escalated:
-- SELECT id, role, plan_tier FROM public.profiles WHERE role = 'ADMIN' OR plan_tier = 'PREMIUM';
