-- ============================================================================
-- Smart Restro: Grant Schema & Table Privileges to Supabase Roles (RLS-guarded)
-- ============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES TO service_role;

-- Replace profiles_select_tenant_members with a SECURITY DEFINER helper
-- to avoid nested RLS evaluation on memberships.
CREATE OR REPLACE FUNCTION public.can_view_member_profile(target_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.memberships target_m
    JOIN public.memberships caller_m
      ON caller_m.tenant_id = target_m.tenant_id
    WHERE target_m.user_id = target_user_id
      AND caller_m.user_id = auth.uid()
      AND caller_m.is_active = TRUE
      AND caller_m.role IN ('owner', 'manager')
  );
$$;

DROP POLICY IF EXISTS profiles_select_tenant_members ON public.profiles;
CREATE POLICY profiles_select_tenant_members ON public.profiles
  FOR SELECT USING (public.can_view_member_profile(id));
