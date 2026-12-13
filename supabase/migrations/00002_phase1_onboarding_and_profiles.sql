-- ============================================================================
-- Smart Restro: Phase 1 - Profiles, Onboarding Persistence, & Branch Enhancements
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend tenants with restaurant onboarding & business metadata
-- ----------------------------------------------------------------------------
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS restaurant_type TEXT NOT NULL DEFAULT 'Restaurant' CHECK (
    restaurant_type IN (
      'Cafe',
      'Restaurant',
      'Hotel',
      'Bakery',
      'Food Court',
      'Cloud Kitchen',
      'Fast Food',
      'Other'
    )
  ),
  ADD COLUMN IF NOT EXISTS contact_number TEXT,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT,
  ADD COLUMN IF NOT EXISTS postal_code TEXT,
  ADD COLUMN IF NOT EXISTS country TEXT DEFAULT 'India',
  ADD COLUMN IF NOT EXISTS business_timings JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS onboarding_step INTEGER NOT NULL DEFAULT 1 CHECK (onboarding_step BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS onboarding_draft JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_tenants_owner_user_id ON public.tenants(owner_user_id);

-- ----------------------------------------------------------------------------
-- 2. Extend branches with location, manager assignment, and timings
-- ----------------------------------------------------------------------------
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT,
  ADD COLUMN IF NOT EXISTS postal_code TEXT,
  ADD COLUMN IF NOT EXISTS country TEXT DEFAULT 'India',
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS manager_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS business_timings JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS is_primary BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_branches_manager_user_id ON public.branches(manager_user_id);

-- ----------------------------------------------------------------------------
-- 3. Create profiles table (synced with auth.users & public.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  phone TEXT,
  avatar_url TEXT,
  is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
  onboarding_step INTEGER NOT NULL DEFAULT 1 CHECK (onboarding_step BETWEEN 1 AND 5),
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  onboarding_draft JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_super_admin());

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid());

-- Allow tenant owners/managers to view profiles of members in their tenant
CREATE POLICY profiles_select_tenant_members ON public.profiles
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM public.memberships target_m
      JOIN public.memberships caller_m
        ON caller_m.tenant_id = target_m.tenant_id
      WHERE target_m.user_id = profiles.id
        AND caller_m.user_id = auth.uid()
        AND caller_m.is_active = TRUE
        AND caller_m.role IN ('owner', 'manager')
    )
  );

-- ----------------------------------------------------------------------------
-- 4. Auto-create user & profile records on Supabase Auth signup
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  meta_full_name TEXT;
  meta_phone TEXT;
BEGIN
  meta_full_name := COALESCE(NEW.raw_user_meta_data->>'full_name', '');
  meta_phone := NULLIF(NEW.raw_user_meta_data->>'phone', '');

  INSERT INTO public.users (id, email, full_name, phone)
  VALUES (NEW.id, NEW.email, NULLIF(meta_full_name, ''), meta_phone)
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.users.full_name),
        phone = COALESCE(EXCLUDED.phone, public.users.phone);

  INSERT INTO public.profiles (id, email, full_name, phone)
  VALUES (NEW.id, NEW.email, NULLIF(meta_full_name, ''), meta_phone)
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        phone = COALESCE(EXCLUDED.phone, public.profiles.phone);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 5. Safe tenant & membership creation policies for authenticated owners
-- ----------------------------------------------------------------------------
CREATE POLICY tenants_select_owner ON public.tenants
  FOR SELECT USING (owner_user_id = auth.uid());

CREATE POLICY tenants_insert_authenticated ON public.tenants
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND owner_user_id = auth.uid());

CREATE POLICY tenants_update_owner ON public.tenants
  FOR UPDATE USING (public.has_tenant_role(id, ARRAY['owner']))
  WITH CHECK (public.has_tenant_role(id, ARRAY['owner']));

-- Allow an authenticated user to create their initial owner membership ONLY
-- when they are the owner_user_id of that tenant.
CREATE POLICY memberships_insert_initial_owner ON public.memberships
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND user_id = auth.uid()
    AND role = 'owner'
    AND EXISTS (
      SELECT 1
      FROM public.tenants t
      WHERE t.id = tenant_id
        AND t.owner_user_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 5b. Atomic Onboarding Completion RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_restaurant_onboarding(
  p_owner_name TEXT,
  p_email TEXT,
  p_phone TEXT,
  p_restaurant_name TEXT,
  p_slug TEXT,
  p_restaurant_type TEXT,
  p_logo_url TEXT,
  p_contact_number TEXT,
  p_address TEXT,
  p_city TEXT,
  p_state TEXT,
  p_postal_code TEXT,
  p_country TEXT,
  p_currency TEXT,
  p_timezone TEXT,
  p_business_timings JSONB,
  p_branch_name TEXT,
  p_branch_code TEXT,
  p_branch_address TEXT,
  p_branch_city TEXT,
  p_branch_state TEXT,
  p_branch_postal_code TEXT,
  p_branch_country TEXT,
  p_branch_phone TEXT,
  p_branch_email TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing_tenant_id UUID;
  v_tenant_id UUID;
  v_branch_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: authenticated user required';
  END IF;

  -- Prevent duplicate tenant creation for an already onboarded owner
  SELECT tenant_id INTO v_existing_tenant_id
  FROM public.memberships
  WHERE user_id = v_user_id AND is_active = TRUE
  LIMIT 1;

  IF v_existing_tenant_id IS NOT NULL THEN
    UPDATE public.profiles
    SET onboarding_step = 5, onboarding_completed = TRUE
    WHERE id = v_user_id;

    RETURN jsonb_build_object(
      'tenant_id', v_existing_tenant_id,
      'already_completed', TRUE
    );
  END IF;

  -- Sync user & profile
  INSERT INTO public.users (id, email, full_name, phone)
  VALUES (v_user_id, p_email, p_owner_name, p_phone)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        phone = EXCLUDED.phone;

  INSERT INTO public.profiles (id, email, full_name, phone, onboarding_step, onboarding_completed, onboarding_draft)
  VALUES (v_user_id, p_email, p_owner_name, p_phone, 5, TRUE, '{}'::jsonb)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        phone = EXCLUDED.phone,
        onboarding_step = 5,
        onboarding_completed = TRUE,
        onboarding_draft = '{}'::jsonb;

  -- Create tenant
  INSERT INTO public.tenants (
    owner_user_id, name, slug, restaurant_type, logo_url,
    contact_number, address, city, state, postal_code, country,
    currency, timezone, business_timings, onboarding_step, onboarding_completed
  )
  VALUES (
    v_user_id, p_restaurant_name, p_slug, p_restaurant_type, NULLIF(p_logo_url, ''),
    p_contact_number, p_address, p_city, p_state, p_postal_code, p_country,
    p_currency, p_timezone, p_business_timings, 5, TRUE
  )
  RETURNING id INTO v_tenant_id;

  -- Create primary branch
  INSERT INTO public.branches (
    tenant_id, name, code, address, city, state, postal_code, country,
    phone, email, manager_user_id, business_timings, is_primary, is_active
  )
  VALUES (
    v_tenant_id, p_branch_name, UPPER(p_branch_code), p_branch_address, p_branch_city,
    p_branch_state, p_branch_postal_code, p_branch_country, p_branch_phone,
    p_branch_email, v_user_id, p_business_timings, TRUE, TRUE
  )
  RETURNING id INTO v_branch_id;

  -- Create owner membership
  INSERT INTO public.memberships (tenant_id, branch_id, user_id, role, is_active)
  VALUES (v_tenant_id, v_branch_id, v_user_id, 'owner', TRUE);

  RETURN jsonb_build_object(
    'tenant_id', v_tenant_id,
    'branch_id', v_branch_id,
    'completed', TRUE
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Storage Bucket for Restaurant Logos
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('restaurant-logos', 'restaurant-logos', TRUE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY restaurant_logos_public_read ON storage.objects
  FOR SELECT USING (bucket_id = 'restaurant-logos');

CREATE POLICY restaurant_logos_authenticated_upload ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'restaurant-logos'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY restaurant_logos_owner_update ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'restaurant-logos'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY restaurant_logos_owner_delete ON storage.objects
  FOR DELETE USING (
    bucket_id = 'restaurant-logos'
    AND auth.uid() IS NOT NULL
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
