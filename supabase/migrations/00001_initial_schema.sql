-- ============================================================================
-- Smart Restro: Foundational Multi-Tenant Schema & Row Level Security (RLS)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- Shared Trigger for updated_at
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. tenants
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  logo_url TEXT,
  currency TEXT NOT NULL DEFAULT 'INR',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. branches
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, code)
);

-- ----------------------------------------------------------------------------
-- 3. users (application profile linked to auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  phone TEXT,
  avatar_url TEXT,
  is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. memberships
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (
    role IN ('super_admin', 'owner', 'manager', 'kitchen_staff', 'cashier', 'waiter')
  ),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, user_id)
);

-- ----------------------------------------------------------------------------
-- 5. restaurant_tables
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.restaurant_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  table_number TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 4 CHECK (capacity > 0),
  section TEXT,
  status TEXT NOT NULL DEFAULT 'available' CHECK (
    status IN ('available', 'occupied', 'reserved', 'inactive')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_id, table_number)
);

-- ----------------------------------------------------------------------------
-- 6. qr_codes
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.qr_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  table_id UUID REFERENCES public.restaurant_tables(id) ON DELETE CASCADE,
  code_token TEXT NOT NULL UNIQUE,
  target_url TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. categories
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 8. menu_items
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  base_price NUMERIC(10, 2) CHECK (base_price IS NULL OR base_price >= 0),
  dietary_type TEXT CHECK (dietary_type IN ('veg', 'non_veg', 'vegan', 'egg', 'unknown')),
  spice_level TEXT CHECK (spice_level IN ('mild', 'medium', 'hot', 'extra_hot')),
  image_url TEXT,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 9. menu_variants
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.menu_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  menu_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 10. menu_addons
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.menu_addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  menu_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 11. orders
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  table_id UUID REFERENCES public.restaurant_tables(id) ON DELETE SET NULL,
  order_number TEXT NOT NULL,
  order_type TEXT NOT NULL DEFAULT 'dine_in' CHECK (
    order_type IN ('dine_in', 'takeaway', 'delivery')
  ),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'confirmed', 'preparing', 'ready', 'served', 'completed', 'cancelled')
  ),
  customer_name TEXT,
  customer_phone TEXT,
  notes TEXT,
  subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, order_number)
);

-- ----------------------------------------------------------------------------
-- 12. order_items
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id UUID REFERENCES public.menu_items(id) ON DELETE SET NULL,
  variant_id UUID REFERENCES public.menu_variants(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  variant_name TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  total_price NUMERIC(10, 2) NOT NULL CHECK (total_price >= 0),
  addons JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 13. order_status_history
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 14. invoices
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'issued' CHECK (
    status IN ('draft', 'issued', 'paid', 'void')
  ),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, invoice_number)
);

-- ----------------------------------------------------------------------------
-- 15. payments
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  method TEXT NOT NULL CHECK (method IN ('cash', 'card', 'upi', 'online', 'other')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'succeeded', 'failed', 'refunded')
  ),
  provider_reference TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 16. inventory
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  sku TEXT,
  unit TEXT NOT NULL DEFAULT 'kg',
  quantity_on_hand NUMERIC(12, 3) NOT NULL DEFAULT 0,
  reorder_level NUMERIC(12, 3) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 17. recipes
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  menu_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  inventory_id UUID NOT NULL REFERENCES public.inventory(id) ON DELETE CASCADE,
  quantity_required NUMERIC(12, 3) NOT NULL CHECK (quantity_required > 0),
  unit TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (menu_item_id, inventory_id)
);

-- ----------------------------------------------------------------------------
-- 18. staff
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 19. subscriptions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'trialing' CHECK (
    status IN ('trialing', 'active', 'past_due', 'canceled', 'expired')
  ),
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  provider_subscription_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 20. feedback
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  customer_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 21. menu_import_jobs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.menu_import_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  uploaded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('pdf', 'image', 'multi_image')),
  file_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'uploaded' CHECK (
    status IN ('uploaded', 'processing', 'extracted', 'review_pending', 'approved', 'published', 'failed')
  ),
  detected_languages JSONB NOT NULL DEFAULT '[]'::jsonb,
  extraction_summary JSONB,
  error_message TEXT,
  approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 22. menu_import_items
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.menu_import_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES public.menu_import_jobs(id) ON DELETE CASCADE,
  category_name TEXT,
  item_name TEXT NOT NULL,
  description TEXT,
  price NUMERIC(10, 2),
  currency TEXT,
  dietary_type TEXT,
  variants JSONB NOT NULL DEFAULT '[]'::jsonb,
  addons JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence_score NUMERIC(4, 3) CHECK (confidence_score >= 0 AND confidence_score <= 1),
  is_duplicate BOOLEAN NOT NULL DEFAULT FALSE,
  duplicate_of_item_id UUID REFERENCES public.menu_items(id) ON DELETE SET NULL,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    review_status IN ('pending', 'approved', 'rejected', 'edited')
  ),
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- Indexes for Tenant Isolation & Query Performance
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_branches_tenant_id ON public.branches(tenant_id);
CREATE INDEX IF NOT EXISTS idx_memberships_tenant_id ON public.memberships(tenant_id);
CREATE INDEX IF NOT EXISTS idx_memberships_user_id ON public.memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_tenant_branch ON public.restaurant_tables(tenant_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_qr_codes_tenant_branch ON public.qr_codes(tenant_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_categories_tenant_id ON public.categories(tenant_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_tenant_category ON public.menu_items(tenant_id, category_id);
CREATE INDEX IF NOT EXISTS idx_menu_variants_tenant_item ON public.menu_variants(tenant_id, menu_item_id);
CREATE INDEX IF NOT EXISTS idx_menu_addons_tenant_item ON public.menu_addons(tenant_id, menu_item_id);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_branch_status ON public.orders(tenant_id, branch_id, status);
CREATE INDEX IF NOT EXISTS idx_order_items_tenant_order ON public.order_items(tenant_id, order_id);
CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON public.order_status_history(tenant_id, order_id);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_order ON public.invoices(tenant_id, order_id);
CREATE INDEX IF NOT EXISTS idx_payments_tenant_order ON public.payments(tenant_id, order_id);
CREATE INDEX IF NOT EXISTS idx_inventory_tenant_branch ON public.inventory(tenant_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_recipes_tenant_menu_item ON public.recipes(tenant_id, menu_item_id);
CREATE INDEX IF NOT EXISTS idx_staff_tenant_branch ON public.staff(tenant_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_tenant_id ON public.subscriptions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_feedback_tenant_id ON public.feedback(tenant_id);
CREATE INDEX IF NOT EXISTS idx_menu_import_jobs_tenant_status ON public.menu_import_jobs(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_menu_import_items_tenant_job ON public.menu_import_items(tenant_id, job_id);

-- ----------------------------------------------------------------------------
-- updated_at Triggers
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'tenants', 'branches', 'users', 'memberships', 'restaurant_tables',
    'qr_codes', 'categories', 'menu_items', 'menu_variants', 'menu_addons',
    'orders', 'order_items', 'invoices', 'payments', 'inventory', 'recipes',
    'staff', 'subscriptions', 'menu_import_jobs', 'menu_import_items'
  ]
  LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;
       CREATE TRIGGER trg_%I_updated_at
       BEFORE UPDATE ON public.%I
       FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl, tbl, tbl, tbl
    );
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- RLS Helper Functions
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = auth.uid()
      AND u.is_super_admin = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.has_tenant_access(target_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin()
    OR EXISTS (
      SELECT 1
      FROM public.memberships m
      WHERE m.tenant_id = target_tenant_id
        AND m.user_id = auth.uid()
        AND m.is_active = TRUE
    );
$$;

CREATE OR REPLACE FUNCTION public.has_tenant_role(target_tenant_id UUID, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin()
    OR EXISTS (
      SELECT 1
      FROM public.memberships m
      WHERE m.tenant_id = target_tenant_id
        AND m.user_id = auth.uid()
        AND m.is_active = TRUE
        AND m.role = ANY(allowed_roles)
    );
$$;

-- ----------------------------------------------------------------------------
-- Enable RLS on All Tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_import_items ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- RLS Policies
-- ----------------------------------------------------------------------------

-- users: users can view/update their own profile; super admins can view all
CREATE POLICY users_select_own_or_admin ON public.users
  FOR SELECT USING (id = auth.uid() OR public.is_super_admin());

CREATE POLICY users_update_own ON public.users
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- tenants: members can view their tenant; super admins & owners can manage
CREATE POLICY tenants_select_member ON public.tenants
  FOR SELECT USING (public.has_tenant_access(id));

CREATE POLICY tenants_manage_admin ON public.tenants
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- memberships: users see own memberships or tenant owners/managers see tenant memberships
CREATE POLICY memberships_select ON public.memberships
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.has_tenant_role(tenant_id, ARRAY['owner', 'manager'])
  );

CREATE POLICY memberships_manage_owner ON public.memberships
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner']));

-- Generic tenant-isolated policies for branch/menu/operations tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'branches', 'restaurant_tables', 'qr_codes', 'categories',
    'menu_items', 'menu_variants', 'menu_addons', 'orders',
    'order_items', 'order_status_history', 'invoices', 'payments',
    'inventory', 'recipes', 'staff', 'subscriptions', 'feedback',
    'menu_import_jobs', 'menu_import_items'
  ]
  LOOP
    EXECUTE format(
      'CREATE POLICY %I_tenant_select ON public.%I
         FOR SELECT USING (public.has_tenant_access(tenant_id));',
      tbl, tbl
    );
  END LOOP;
END;
$$;

-- Write policies with role restrictions
CREATE POLICY branches_write_owner_manager ON public.branches
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']));

CREATE POLICY restaurant_tables_write_staff ON public.restaurant_tables
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'waiter']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'waiter']));

CREATE POLICY qr_codes_write_owner_manager ON public.qr_codes
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']));

CREATE POLICY categories_write_owner_manager ON public.categories
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']));

CREATE POLICY menu_items_write_owner_manager ON public.menu_items
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']));

CREATE POLICY menu_variants_write_owner_manager ON public.menu_variants
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']));

CREATE POLICY menu_addons_write_owner_manager ON public.menu_addons
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']));

CREATE POLICY orders_write_ops ON public.orders
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'kitchen_staff', 'cashier', 'waiter']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'kitchen_staff', 'cashier', 'waiter']));

CREATE POLICY order_items_write_ops ON public.order_items
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'cashier', 'waiter']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'cashier', 'waiter']));

CREATE POLICY order_status_history_insert_ops ON public.order_status_history
  FOR INSERT WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'kitchen_staff', 'cashier', 'waiter']));

CREATE POLICY invoices_write_billing ON public.invoices
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'cashier']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'cashier']));

CREATE POLICY payments_write_billing ON public.payments
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'cashier']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'cashier']));

CREATE POLICY inventory_write_manager ON public.inventory
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'kitchen_staff']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager', 'kitchen_staff']));

CREATE POLICY recipes_write_manager ON public.recipes
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']));

CREATE POLICY staff_write_owner_manager ON public.staff
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']));

CREATE POLICY subscriptions_write_admin ON public.subscriptions
  FOR ALL USING (public.is_super_admin() OR public.has_tenant_role(tenant_id, ARRAY['owner']))
  WITH CHECK (public.is_super_admin() OR public.has_tenant_role(tenant_id, ARRAY['owner']));

CREATE POLICY feedback_insert_member ON public.feedback
  FOR INSERT WITH CHECK (public.has_tenant_access(tenant_id));

-- AI Menu Importer: extraction & review by owner/manager; publishing gated by owner approval
CREATE POLICY menu_import_jobs_write_owner_manager ON public.menu_import_jobs
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']));

CREATE POLICY menu_import_items_write_owner_manager ON public.menu_import_items
  FOR ALL USING (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']))
  WITH CHECK (public.has_tenant_role(tenant_id, ARRAY['owner', 'manager']));
